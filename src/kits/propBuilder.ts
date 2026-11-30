import * as THREE from 'three';
import { createSoftContactShadowTexture } from './pbrMaterials';
import { createWarmRoomRig } from './warmRoomRig';

/**
 * Refactored S01 Sunlit Desk PropBuilder embedded inside the Full Enclosed Warm Afternoon Study Room
 * (`warmRoomRig.ts`):
 * - Analytical Oak Desk Slab (6-layer FBM grain + plank seams) with Real Heightmap PCSS Soft Shadows
 *   + Swaying Arched Window Mullion & Tree-Canopy Gobo + Soft Contact Shadows
 * - Full warm room enclosure behind the desk (arched sunlit windows, exterior swaying foliage,
 *   bookshelf, terracotta plant, brass architect lamp, volumetric god-rays, 1,000+ CoC dust motes)
 * - Exposes getBlueprintQuad(camera) for true 3D projective homography portal transitions!
 */

const HEIGHT_BAKE_VERT = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
out float vWorldY;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldY = wp.y;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const HEIGHT_BAKE_FRAG = /* glsl */ `
precision highp float;
in float vWorldY;
out vec4 fragColor;
void main() {
  float h = clamp(vWorldY / 1.4, 0.0, 1.0);
  fragColor = vec4(h, h, h, 1.0);
}
`;

const OAK_DESK_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
out vec3 vWorldPos;
out vec2 vUv;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const OAK_DESK_FRAG = /* glsl */ `
precision highp float;
in vec3 vWorldPos;
in vec2 vUv;
uniform sampler2D tHeightMap;
uniform vec2 uMapHalfExtent;
uniform vec3 uSunDir;
uniform vec3 uCamPos;
uniform float uTime;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(11.7, 23.1);
    a *= 0.5;
  }
  return v;
}

float sampleHeight(vec2 xz) {
  vec2 uv = xz / (uMapHalfExtent * 2.0) + 0.5;
  if (any(lessThan(uv, vec2(0.002))) || any(greaterThan(uv, vec2(0.998)))) return 0.0;
  return texture(tHeightMap, uv).r * 1.4;
}

float windowLeafGobo(vec3 wp, vec3 sunDir) {
  vec2 proj = wp.xz - sunDir.xz / max(sunDir.y, 0.15) * (wp.y + 2.4);
  vec2 w = proj * 0.24 + vec2(-0.08, 0.12);
  float archMask = smoothstep(1.15, 0.92, abs(w.x)) * smoothstep(1.05, 0.84, abs(w.y));
  float mullionX = smoothstep(0.025, 0.055, abs(w.x - 0.05));
  float mullionY = smoothstep(0.025, 0.055, abs(w.y + 0.1));
  float frame = archMask * mix(0.32, 1.0, mullionX * mullionY);

  vec2 gp = proj * 1.15 + vec2(sin(uTime * 0.65) + 0.45 * sin(uTime * 1.37), cos(uTime * 0.49)) * 0.28;
  float canopy = fbm(gp * 0.45 + vec2(uTime * 0.04, 0.0)) * 0.72
               + vnoise(gp * 1.55 + sin(uTime * 0.75 + gp.yx * 0.5) * 0.18) * 0.28;
  float leaves = smoothstep(0.34, 0.56, canopy) * 0.78 + 0.22;
  return mix(0.34, 1.0, frame * leaves);
}

void computeHeightShadowAO(vec3 wp, vec3 sunDir, out float shadow, out float ao) {
  float occ = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398 + 0.3;
    vec2 dir = vec2(cos(a), sin(a));
    float h1 = sampleHeight(wp.xz + dir * 0.085);
    float h2 = sampleHeight(wp.xz + dir * 0.22);
    occ += clamp((h1 - wp.y) * 5.2, 0.0, 1.0) * 0.65 + clamp((h2 - wp.y) * 2.2, 0.0, 1.0) * 0.35;
  }
  ao = clamp(1.0 - (occ / 8.0) * 0.78, 0.24, 1.0);

  vec2 stepDir = normalize(sunDir.xz);
  float slope = sunDir.y / max(length(sunDir.xz), 0.001);
  float lit = 1.0;
  float t = 0.04;
  for (int i = 0; i < 16; i++) {
    vec2 p = wp.xz + stepDir * t;
    float h = sampleHeight(p);
    float rayY = wp.y + slope * t;
    if (h > rayY + 0.004) {
      float pen = clamp(0.015 + t * 0.14, 0.015, 0.28);
      lit = min(lit, clamp((rayY - h + pen) / pen, 0.0, 1.0));
    }
    t += 0.065 + t * 0.12;
  }
  shadow = mix(0.28, 1.0, lit);
}

void main() {
  vec2 p = vWorldPos.xz;
  float plankIdx = floor(p.y * 1.65);
  float plankFrac = fract(p.y * 1.65);
  float seam = smoothstep(0.0, 0.016, plankFrac) * smoothstep(0.0, 0.016, 1.0 - plankFrac);

  vec2 woodUv = vec2(p.x * 0.55 + plankIdx * 3.7, p.y * 4.8);
  float warp = fbm(woodUv * vec2(0.8, 0.45)) * 1.35;
  float rings = sin((woodUv.y * 3.8 + warp * 5.5) * 3.14159) * 0.5 + 0.5;
  float pores = vnoise(vec2(p.x * 46.0, p.y * 6.0));
  float fine = fbm(vec2(p.x * 16.0, p.y * 2.5));

  vec3 oakLight = vec3(0.46, 0.27, 0.125);
  vec3 oakDark  = vec3(0.25, 0.13, 0.055);
  vec3 albedo = mix(oakDark, oakLight, clamp(rings * 0.62 + fine * 0.38, 0.0, 1.0));
  albedo *= (0.86 + 0.14 * pores) * (0.94 + 0.06 * sin(plankIdx * 7.3));
  albedo *= mix(0.42, 1.0, seam);

  vec3 sunDir = normalize(uSunDir);
  float gobo = windowLeafGobo(vWorldPos, sunDir);
  float shadow, ao;
  computeHeightShadowAO(vWorldPos, sunDir, shadow, ao);

  vec3 sunCol = vec3(1.52, 1.16, 0.74);
  vec3 ambCol = vec3(0.32, 0.28, 0.24);
  vec3 color = albedo * (ambCol * ao + sunCol * max(sunDir.y, 0.0) * shadow * gobo);

  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 N = normalize(vec3((pores - 0.5) * 0.045, 1.0, (rings - 0.5) * 0.035));
  vec3 H = normalize(V + sunDir);
  float spec = pow(max(dot(N, H), 0.0), 42.0) * shadow * gobo * (0.45 + 0.55 * seam);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  color += sunCol * spec * 0.36 + vec3(0.48, 0.40, 0.32) * fres * ao * 0.22;

  fragColor = vec4(color, 1.0);
}
`;

function createRulerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 160);
  g.addColorStop(0, '#E3C391');
  g.addColorStop(0.5, '#D4AE74');
  g.addColorStop(1, '#BE9458');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 160);

  ctx.fillStyle = 'rgba(110,68,26,0.08)';
  for (let i = 0; i < 32; i++) {
    ctx.fillRect(0, i * 5, 1024, 1.5);
  }

  ctx.strokeStyle = '#2A1D12';
  ctx.fillStyle = '#2A1D12';
  ctx.font = "700 22px 'JetBrains Mono', monospace";
  ctx.textAlign = 'center';
  const startX = 32;
  const stepX = (1024 - 64) / 290;
  for (let mm = 0; mm <= 290; mm++) {
    const x = startX + mm * stepX;
    const isCm = mm % 10 === 0;
    const isHalf = mm % 5 === 0;
    const len = isCm ? 54 : isHalf ? 36 : 22;
    ctx.lineWidth = isCm ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, len);
    ctx.stroke();
    if (isCm && mm <= 280 && mm % 20 === 0) {
      ctx.fillText(String(mm / 10), x, 84);
    }
  }
  ctx.font = "700 18px 'Noto Serif SC', serif";
  ctx.fillStyle = 'rgba(42,29,18,0.65)';
  ctx.fillText('SHANGSHUAI · 290mm PRECISION SCALE', 512, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBookCoverTexture(title: string, sub: string, bgHex: string, foilHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 720;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 720);

  ctx.strokeStyle = foilHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, 456, 664);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(40, 40, 432, 640);

  ctx.fillStyle = foilHex;
  ctx.textAlign = 'center';
  ctx.font = "900 44px 'Noto Serif SC', serif";
  ctx.fillText(title, 256, 230);
  ctx.font = "700 22px 'JetBrains Mono', monospace";
  ctx.fillText(sub, 256, 295);

  ctx.beginPath();
  ctx.moveTo(256, 410);
  ctx.lineTo(296, 450);
  ctx.lineTo(256, 490);
  ctx.lineTo(216, 450);
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createReportPaperTexture(variant: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 720;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#F7F3EA';
  ctx.fillRect(0, 0, 512, 720);

  ctx.fillStyle = '#1E1B18';
  ctx.fillRect(42, 46, 428, 3);
  ctx.font = "700 18px 'JetBrains Mono', monospace";
  ctx.fillText(variant === 0 ? '2026 HEALTHCARE MACRO BRIEF' : 'SHANGHAI BIO-CLUSTER REPORT', 42, 36);

  ctx.strokeStyle = '#C4382A';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const x = 52 + i * 34;
    const y = 260 - Math.pow(i / 12, 1.8) * 110 + Math.sin(i + variant) * 8;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.strokeStyle = '#2A5A8A';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const x = 52 + i * 34;
    const y = 275 - i * 2.5 + Math.cos(i * 0.7) * 5;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = 'rgba(28,24,20,0.22)';
  for (let row = 0; row < 16; row++) {
    const y = 330 + row * 21;
    const w = row % 4 === 3 ? 260 : 410;
    ctx.fillRect(42, y, w, 6);
  }

  if (variant === 0) {
    // Glowing golden portal blueprint aperture on top sheet
    const g = ctx.createRadialGradient(256, 205, 16, 256, 205, 160);
    g.addColorStop(0, 'rgba(255, 240, 195, 0.88)');
    g.addColorStop(0.55, 'rgba(218, 168, 72, 0.28)');
    g.addColorStop(1, 'rgba(218, 168, 72, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(42, 108, 428, 195);

    ctx.strokeStyle = '#D49A34';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(42, 108, 428, 195);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface SunlitDeskRig {
  scene: THREE.Scene;
  topPaperMesh: THREE.Mesh;
  topPaperBasePos: Float32Array;
  steamGroup: THREE.Group;
  deskMat: THREE.RawShaderMaterial;
  bakeHeightMap: (renderer: THREE.WebGLRenderer) => void;
  getBlueprintQuad: (camera: THREE.PerspectiveCamera) => [number, number, number, number, number, number, number, number];
  update: (t: number, camPos: THREE.Vector3) => void;
  dispose: () => void;
}

export function createSunlitDeskRig(envMap: THREE.Texture, isSoftwareGl = false): SunlitDeskRig {
  const room = createWarmRoomRig(envMap, isSoftwareGl, {
    dustCount: isSoftwareGl ? 500 : 950,
    focusDist: 3.1,
    aperture: 0.036,
  });
  const scene = room.scene;
  const sunDir = new THREE.Vector3(-0.36, 0.52, -0.77).normalize();

  // Heightmap bake render target for tabletop PCSS soft shadows
  const heightRT = new THREE.WebGLRenderTarget(512, 512, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  });
  const mapHalfExtent = new THREE.Vector2(4.6, 1.85);

  const deskMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: OAK_DESK_VERT,
    fragmentShader: OAK_DESK_FRAG,
    uniforms: {
      tHeightMap: { value: heightRT.texture },
      uMapHalfExtent: { value: mapHalfExtent },
      uSunDir: { value: sunDir },
      uCamPos: { value: new THREE.Vector3(0, 2.2, 3.6) },
      uTime: { value: 0 },
    },
  });
  // Analytical PCSS oak tabletop veneer resting cleanly on y = 0.002 over the solid chamfered table
  const deskGeo = new THREE.PlaneGeometry(9.2, 3.6);
  deskGeo.rotateX(-Math.PI / 2);
  const deskMesh = new THREE.Mesh(deskGeo, deskMat);
  deskMesh.position.y = 0.002;
  scene.add(deskMesh);

  const propsGroup = new THREE.Group();
  propsGroup.position.y = 0.002;
  scene.add(propsGroup);

  const contactTex = createSoftContactShadowTexture(256);
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const contactGeo = new THREE.PlaneGeometry(1, 1);
  contactGeo.rotateX(-Math.PI / 2);

  const texturesToDispose: THREE.Texture[] = [contactTex];
  const geometriesToDispose: THREE.BufferGeometry[] = [deskGeo, contactGeo];
  const materialsToDispose: THREE.Material[] = [deskMat, contactMat];

  const addContactShadow = (x: number, z: number, sx: number, sz: number) => {
    const m = new THREE.Mesh(contactGeo, contactMat);
    m.position.set(x, 0.003, z);
    m.scale.set(sx, 1, sz);
    propsGroup.add(m);
  };

  // 1. Stack of 3 hardcover industry books with gold foil covers & cream pages
  const bookSpecs = [
    { title: '中国大健康年鉴', sub: '1999 — 2026', bg: '#18342E', foil: '#E5C588', y: 0.075, rotY: 0.14, x: -2.05, z: -0.78 },
    { title: '医药产业周期论', sub: 'SHANGSHUAI', bg: '#4E1D1B', foil: '#F1D499', y: 0.225, rotY: -0.06, x: -1.98, z: -0.72 },
    { title: '全球合规出海志', sub: 'VOL. XXVII', bg: '#1A263C', foil: '#E8C984', y: 0.375, rotY: 0.08, x: -1.92, z: -0.68 },
  ];
  addContactShadow(-2.0, -0.74, 1.5, 1.9);

  const pageMat = new THREE.MeshStandardMaterial({ color: '#F0E8D4', roughness: 0.85, metalness: 0.0 });
  materialsToDispose.push(pageMat);

  for (const b of bookSpecs) {
    const coverTex = createBookCoverTexture(b.title, b.sub, b.bg, b.foil);
    texturesToDispose.push(coverTex);
    const coverMat = new THREE.MeshStandardMaterial({ map: coverTex, color: 0xffffff, roughness: 0.52, metalness: 0.12 });
    const spineMat = new THREE.MeshStandardMaterial({ color: b.bg, roughness: 0.45, metalness: 0.18 });
    materialsToDispose.push(coverMat, spineMat);

    const g = new THREE.Group();
    const coverGeo = new THREE.BoxGeometry(1.18, 0.15, 1.62);
    const pagesGeo = new THREE.BoxGeometry(1.12, 0.12, 1.56);
    geometriesToDispose.push(coverGeo, pagesGeo);

    const cover = new THREE.Mesh(coverGeo, [pageMat, spineMat, coverMat, spineMat, pageMat, pageMat]);
    cover.castShadow = true;
    cover.receiveShadow = true;
    const pages = new THREE.Mesh(pagesGeo, pageMat);
    pages.position.x = 0.025;
    g.add(cover, pages);
    g.position.set(b.x, b.y, b.z);
    g.rotation.y = b.rotY;
    propsGroup.add(g);
  }

  // 2. Wooden precision ruler with 290 millimeter ticks
  const rulerTex = createRulerTexture();
  texturesToDispose.push(rulerTex);
  const rulerGeo = new THREE.BoxGeometry(2.35, 0.032, 0.28);
  const rulerTopMat = new THREE.MeshStandardMaterial({ map: rulerTex, color: 0xffffff, roughness: 0.48, metalness: 0.05 });
  const rulerSideMat = new THREE.MeshStandardMaterial({ color: '#B58950', roughness: 0.58 });
  geometriesToDispose.push(rulerGeo);
  materialsToDispose.push(rulerTopMat, rulerSideMat);
  const ruler = new THREE.Mesh(rulerGeo, [
    rulerSideMat, rulerSideMat, rulerTopMat, rulerSideMat, rulerSideMat, rulerSideMat,
  ]);
  ruler.castShadow = true;
  ruler.position.set(-0.35, 0.017, 1.12);
  ruler.rotation.y = -0.18;
  propsGroup.add(ruler);
  addContactShadow(-0.35, 1.12, 2.45, 0.42);

  // 3. 7 staggered A4 business reports (top sheet subdivided for breeze corner lift)
  const paperTex0 = createReportPaperTexture(0);
  const paperTex1 = createReportPaperTexture(1);
  texturesToDispose.push(paperTex0, paperTex1);

  const lowerSheetGeo = new THREE.BoxGeometry(1.38, 0.008, 1.92);
  const lowerSheetMat = new THREE.MeshStandardMaterial({ map: paperTex1, color: 0xffffff, roughness: 0.88 });
  geometriesToDispose.push(lowerSheetGeo);
  materialsToDispose.push(lowerSheetMat);

  addContactShadow(0.06, 0.04, 1.65, 2.15);
  for (let i = 0; i < 6; i++) {
    const sheet = new THREE.Mesh(lowerSheetGeo, lowerSheetMat);
    sheet.castShadow = true;
    sheet.receiveShadow = true;
    sheet.position.set(0.05 + (i - 3) * 0.035, 0.006 + i * 0.011, 0.02 + Math.sin(i * 1.9) * 0.04);
    sheet.rotation.y = (i - 2.5) * 0.038;
    propsGroup.add(sheet);
  }

  const topPaperGeo = new THREE.PlaneGeometry(1.38, 1.92, 16, 20);
  topPaperGeo.rotateX(-Math.PI / 2);
  const topPaperBasePos = new Float32Array(topPaperGeo.attributes.position.array);
  const topPaperMat = new THREE.MeshStandardMaterial({
    map: paperTex0,
    color: 0xffffff,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  geometriesToDispose.push(topPaperGeo);
  materialsToDispose.push(topPaperMat);
  const topPaperMesh = new THREE.Mesh(topPaperGeo, topPaperMat);
  topPaperMesh.castShadow = true;
  topPaperMesh.receiveShadow = true;
  topPaperMesh.position.set(0.08, 0.078, 0.04);
  topPaperMesh.rotation.y = 0.04;
  propsGroup.add(topPaperMesh);

  // 4. Lathe ceramic teacup with handle, amber tea liquid, and rising steam wisps
  const cupProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.28, 0.05),
    new THREE.Vector2(0.35, 0.42),
    new THREE.Vector2(0.36, 0.52),
    new THREE.Vector2(0.31, 0.52),
    new THREE.Vector2(0.29, 0.1),
    new THREE.Vector2(0.0, 0.08),
  ];
  const cupGeo = new THREE.LatheGeometry(cupProfile, 36);
  const cupMat = new THREE.MeshStandardMaterial({ color: '#D9CFC1', roughness: 0.34, metalness: 0.04 });
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.33, 0.42, 0),
    new THREE.Vector3(0.50, 0.38, 0),
    new THREE.Vector3(0.49, 0.19, 0),
    new THREE.Vector3(0.30, 0.15, 0),
  ]);
  const handleGeo = new THREE.TubeGeometry(handleCurve, 20, 0.034, 10, false);
  const teaGeo = new THREE.CircleGeometry(0.305, 28);
  teaGeo.rotateX(-Math.PI / 2);
  const teaMat = new THREE.MeshPhysicalMaterial({
    color: '#6E3512',
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1.0,
  });
  geometriesToDispose.push(cupGeo, handleGeo, teaGeo);
  materialsToDispose.push(cupMat, teaMat);

  const cupGroup = new THREE.Group();
  const cupBody = new THREE.Mesh(cupGeo, cupMat);
  cupBody.castShadow = true;
  cupGroup.add(cupBody, new THREE.Mesh(handleGeo, cupMat));
  const teaMesh = new THREE.Mesh(teaGeo, teaMat);
  teaMesh.position.y = 0.44;
  cupGroup.add(teaMesh);
  cupGroup.position.set(1.88, 0.002, -0.52);
  cupGroup.rotation.y = -0.65;
  propsGroup.add(cupGroup);
  addContactShadow(1.88, -0.52, 0.85, 0.85);

  const steamGroup = new THREE.Group();
  steamGroup.position.set(1.88, 0.48, -0.52);
  const steamGeo = new THREE.PlaneGeometry(0.18, 0.65, 4, 12);
  const steamMat = new THREE.MeshBasicMaterial({
    color: '#FFF4E0',
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  geometriesToDispose.push(steamGeo);
  materialsToDispose.push(steamMat);
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(steamGeo, steamMat);
    s.position.set((i - 1.5) * 0.06, 0.3 + i * 0.06, (i % 2 - 0.5) * 0.05);
    s.rotation.y = i * 0.8;
    steamGroup.add(s);
  }
  scene.add(steamGroup);

  // 5. Fountain pen with lacquered barrel, brushed brass cap ring & gold nib
  const penGroup = new THREE.Group();
  const barrelGeo = new THREE.CylinderGeometry(0.036, 0.03, 0.92, 18);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrelMat = new THREE.MeshStandardMaterial({ color: '#14171E', roughness: 0.18, metalness: 0.25 });
  const ringGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.14, 18);
  ringGeo.rotateZ(Math.PI / 2);
  const brassMat = new THREE.MeshStandardMaterial({ color: '#E0B45A', roughness: 0.22, metalness: 0.94 });
  const nibGeo = new THREE.ConeGeometry(0.03, 0.2, 14);
  nibGeo.rotateZ(-Math.PI / 2);
  geometriesToDispose.push(barrelGeo, ringGeo, nibGeo);
  materialsToDispose.push(barrelMat, brassMat);
  penGroup.add(new THREE.Mesh(barrelGeo, barrelMat));
  const ringMesh = new THREE.Mesh(ringGeo, brassMat);
  ringMesh.position.x = 0.24;
  penGroup.add(ringMesh);
  const nibMesh = new THREE.Mesh(nibGeo, brassMat);
  nibMesh.position.x = 0.56;
  penGroup.add(nibMesh);
  penGroup.position.set(1.25, 0.038, 0.72);
  penGroup.rotation.y = 0.52;
  propsGroup.add(penGroup);

  // 6. Two bent brass paperclips
  const clipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.1, 0, 0),
    new THREE.Vector3(0.11, 0, 0),
    new THREE.Vector3(0.14, 0, 0.035),
    new THREE.Vector3(0.11, 0, 0.07),
    new THREE.Vector3(-0.08, 0, 0.07),
    new THREE.Vector3(-0.10, 0, 0.045),
    new THREE.Vector3(-0.08, 0, 0.022),
    new THREE.Vector3(0.07, 0, 0.022),
  ]);
  const clipGeo = new THREE.TubeGeometry(clipCurve, 28, 0.006, 6, false);
  geometriesToDispose.push(clipGeo);
  const clip1 = new THREE.Mesh(clipGeo, brassMat);
  clip1.position.set(1.05, 0.008, 1.15);
  clip1.rotation.y = 0.85;
  const clip2 = new THREE.Mesh(clipGeo, brassMat);
  clip2.position.set(1.24, 0.008, 1.28);
  clip2.rotation.y = -0.4;
  propsGroup.add(clip1, clip2);

  // Top-down orthographic heightmap baking pass (only propsGroup!)
  const bakeCam = new THREE.OrthographicCamera(
    -mapHalfExtent.x,
    mapHalfExtent.x,
    mapHalfExtent.y,
    -mapHalfExtent.y,
    0.1,
    10,
  );
  bakeCam.position.set(0, 4.5, 0);
  bakeCam.up.set(0, 0, -1);
  bakeCam.lookAt(0, 0, 0);

  const bakeMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: HEIGHT_BAKE_VERT,
    fragmentShader: HEIGHT_BAKE_FRAG,
  });
  materialsToDispose.push(bakeMat);

  let baked = false;
  const bakeHeightMap = (renderer: THREE.WebGLRenderer) => {
    if (baked) return;
    baked = true;
    const prevTarget = renderer.getRenderTarget();
    const prevOverride = scene.overrideMaterial;
    // Temporarily isolate propsGroup visibility by toggling scene children
    const visStates = scene.children.map((c) => {
      const prev = c.visible;
      c.visible = c === propsGroup;
      return prev;
    });
    scene.overrideMaterial = bakeMat;

    renderer.setRenderTarget(heightRT);
    renderer.setClearColor('#000000', 1);
    renderer.clear();
    renderer.render(scene, bakeCam);

    scene.overrideMaterial = prevOverride;
    scene.children.forEach((c, idx) => {
      c.visible = visStates[idx];
    });
    renderer.setRenderTarget(prevTarget);
  };

  // Project the top blueprint frame onto normalized [0..1] screen UV corners for 3D homography portal!
  const tmpV = new THREE.Vector3();
  const getBlueprintQuad = (
    camera: THREE.PerspectiveCamera,
  ): [number, number, number, number, number, number, number, number] => {
    topPaperMesh.updateMatrixWorld();
    const localCorners: Array<[number, number, number]> = [
      [-0.52, 0.01, 0.05], // bottom-left
      [0.52, 0.01, 0.05],  // bottom-right
      [0.52, 0.01, -0.62], // top-right
      [-0.52, 0.01, -0.62], // top-left
    ];
    const out: number[] = [];
    for (const [lx, ly, lz] of localCorners) {
      tmpV.set(lx, ly, lz).applyMatrix4(topPaperMesh.matrixWorld).project(camera);
      out.push(tmpV.x * 0.5 + 0.5, tmpV.y * 0.5 + 0.5);
    }
    return out as [number, number, number, number, number, number, number, number];
  };

  const update = (t: number, camPos: THREE.Vector3) => {
    room.update(t, camPos);
    deskMat.uniforms.uTime.value = t;
    (deskMat.uniforms.uCamPos.value as THREE.Vector3).copy(camPos);

    const posAttr = topPaperGeo.attributes.position as THREE.BufferAttribute;
    const breeze = 0.08 + 0.065 * Math.sin(t * 1.65) + 0.03 * Math.sin(t * 3.4);
    for (let i = 0; i < posAttr.count; i++) {
      const bx = topPaperBasePos[i * 3];
      const by = topPaperBasePos[i * 3 + 1];
      const bz = topPaperBasePos[i * 3 + 2];
      const corner = Math.max(0, (bx - 0.05) / 0.64) * Math.max(0, (-bz - 0.15) / 0.81);
      const lift = corner * corner * breeze * 1.45;
      posAttr.setXYZ(i, bx - lift * 0.25, by + lift, bz + lift * 0.18);
    }
    posAttr.needsUpdate = true;
    topPaperGeo.computeVertexNormals();

    steamGroup.children.forEach((child, idx) => {
      child.position.y = 0.26 + ((t * 0.14 + idx * 0.25) % 0.45);
      child.position.x = Math.sin(t * 1.4 + idx * 2.1) * 0.06;
    });
  };

  return {
    scene,
    topPaperMesh,
    topPaperBasePos,
    steamGroup,
    deskMat,
    bakeHeightMap,
    getBlueprintQuad,
    update,
    dispose: () => {
      heightRT.dispose();
      texturesToDispose.forEach((tex) => tex.dispose());
      geometriesToDispose.forEach((geo) => geo.dispose());
      materialsToDispose.forEach((mat) => mat.dispose());
      room.dispose();
    },
  };
}
