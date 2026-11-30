import * as THREE from 'three';
import { createOakWoodMaps } from './pbrMaterials';

/**
 * Shared Warm Afternoon Sunlit Study Room Architectural Rig (S01 & S10)
 * Directly inspired by "The Last Boring Slide" (`wb` / `V5`):
 * - Fully enclosed warm plaster & wainscoting room (ZERO black/teal void!)
 * - Triple-arched walnut windows looking out onto sunlit tree canopy & warm sky
 * - Analytical planked oak floor with roomRay() window reflection + dynamic swaying foliage Gobo
 * - Bookshelf with varied hardcover volumes, terracotta potted plant with swaying leaves, brass lamp
 * - Volumetric sunlit God-Ray shafts + 1,000+ area-conserving Circle-of-Confusion golden dust motes
 */

const ROOM_FLOOR_VERT = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
out vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const ROOM_FLOOR_FRAG = /* glsl */ `
precision highp float;
in vec3 vW;
uniform float uTime;
uniform vec3 uSun;
uniform vec3 uCam;
out vec4 fragColor;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vn2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fb2(vec2 p) {
  return vn2(p) * 0.5 + vn2(p * 2.03 + 7.1) * 0.25 + vn2(p * 4.1 + 3.7) * 0.125 + vn2(p * 8.3 + 1.9) * 0.0625;
}

float archWindows(vec2 q, float blur) {
  float cx = mod(q.x + 1.4, 2.8) - 1.4;
  float w = 0.85;
  float yc = 1.65;
  float d = q.y > yc ? length(vec2(cx, q.y - yc)) - w : abs(cx) - w;
  float mask = smoothstep(blur, -blur, d) * smoothstep(-0.35 - blur, -0.35 + blur, q.y);
  // Window mullions
  float mx = smoothstep(0.015 - blur, 0.015 + blur, abs(cx));
  float by = mod(q.y + 0.35, 0.72) - 0.36;
  float my = smoothstep(0.012 - blur, 0.012 + blur, 0.36 - abs(by));
  return mask * mix(0.28, 1.0, mx * my);
}

float foliageGobo(vec2 q) {
  vec2 sway = vec2(sin(uTime * 0.52 + q.y * 0.65), cos(uTime * 0.44 + q.x * 0.5)) * 0.11;
  float n = vn2(q * 1.25 + sway + 3.0) * 0.62 + vn2(q * 3.1 + sway * 2.0) * 0.38;
  return mix(0.26, 1.0, smoothstep(0.35, 0.60, n));
}

float windowSunlight(vec3 p) {
  // Windows sit on the back/left sunlit wall at z = -5.2
  float t = (-5.2 - p.z) / min(uSun.z, -0.15);
  if (t < 0.0) return 0.0;
  vec2 q = p.xy + uSun.xy * t;
  float blur = 0.012 + 0.016 * t;
  return archWindows(q, blur) * foliageGobo(q) * step(-5.2, q.x) * step(q.x, 5.2);
}

vec3 skyOut(vec3 d) {
  float h = clamp(d.y * 1.9 + 0.18, 0.0, 1.0);
  return mix(vec3(1.35, 1.02, 0.66), vec3(0.74, 0.84, 0.96), h) * 1.35;
}

// Analytical room reflection tracer for warm oak plank sheen
vec3 roomReflect(vec3 o, vec3 d) {
  float tz = d.z < -1e-4 ? (-5.2 - o.z) / d.z : (5.5 - o.z) / max(d.z, 1e-4);
  vec3 p = o + d * min(tz, 16.0);
  if (d.z < 0.0) {
    float w = archWindows(p.xy, 0.045);
    vec3 wall = vec3(0.48, 0.42, 0.34);
    return mix(wall, skyOut(d), w);
  }
  return vec3(0.26, 0.21, 0.16);
}

void main() {
  // Staggered plank oak hardwood flooring at y = -1.6
  float w = 0.22;
  float row = floor((vW.z + 12.0) / w);
  float off = hash11(row) * 2.8;
  float L = 1.95;
  float id = floor((vW.x + off) / L);
  float h = hash12(vec2(row, id));
  vec2 fz = vec2(fract((vW.z + 12.0) / w), fract((vW.x + off) / L));
  float fw = fwidth(vW.z) / w;
  float fx = fwidth(vW.x) / L;
  float seam = 1.0 - smoothstep(0.0, 0.025 + fw, min(fz.x, 1.0 - fz.x))
                    * smoothstep(0.0, 0.0025 + fx, min(fz.y, 1.0 - fz.y));
  seam *= clamp(0.45 / max(fw, 1e-4), 0.0, 1.0);

  float g = fb2(vec2(vW.x * 1.4 + h * 29.0, vW.z * 26.0 + h * 9.0));
  float g2 = vn2(vec2(vW.x * 7.5 + h * 17.0, vW.z * 110.0));
  vec3 alb = mix(vec3(0.24, 0.145, 0.078), vec3(0.46, 0.30, 0.165), g * 0.78 + 0.22 * g2) * (0.78 + 0.38 * h);
  alb *= 1.0 - seam * 0.65;

  float sunWin = windowSunlight(vW);
  // Subtle table shadow under desk footprint (x in [-4.5, 4.5], z in [-1.8, 1.8])
  float underDesk = smoothstep(4.7, 3.8, abs(vW.x)) * smoothstep(2.0, 1.4, abs(vW.z));
  float ao = mix(1.0, 0.42, underDesk);

  vec3 amb = vec3(0.36, 0.31, 0.25) * ao;
  vec3 sun = vec3(1.65, 1.24, 0.78) * sunWin * (1.0 - underDesk * 0.75);
  vec3 col = alb * (amb + sun);

  vec3 V = normalize(uCam - vW);
  vec3 nn = normalize(vec3((vn2(vW.xz * 3.0) - 0.5) * 0.015, 1.0, (vn2(vW.xz * 9.0) - 0.5) * 0.025));
  vec3 R = reflect(-V, nn);
  R.y = abs(R.y);
  float fres = (0.04 + 0.55 * pow(1.0 - max(dot(nn, V), 0.0), 4.0)) * (1.0 - seam * 0.6) * ao;
  col += roomReflect(vW, R) * fres;

  fragColor = vec4(col, 1.0);
}
`;

const GOD_RAY_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const GOD_RAY_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime;
uniform float uOpacity;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  // Soft volumetric window sunlight shaft with drifting tree-leaf gobo streaks
  float edgeX = sin(vUv.x * 3.14159265);
  float topFade = smoothstep(1.0, 0.65, vUv.y);
  float botFade = smoothstep(0.0, 0.25, vUv.y);
  float streak = vnoise(vec2(vUv.x * 6.5 + sin(uTime * 0.45) * 0.35, vUv.y * 2.2 - uTime * 0.08));
  float beam = pow(edgeX, 1.8) * topFade * botFade * (0.45 + 0.55 * streak);
  vec3 gold = vec3(1.25, 0.95, 0.55);
  fragColor = vec4(gold * beam * uOpacity, 0.0);
}
`;

const DUST_COC_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec4 aSeed;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uTime;
uniform float uFocusDist;
uniform float uAperture;
out float vAlpha;
void main() {
  vec3 p = position;
  p.x += sin(uTime * (0.28 + aSeed.x * 0.35) + aSeed.w * 24.0) * 0.28;
  p.y += sin(uTime * (0.22 + aSeed.y * 0.25) + aSeed.z * 18.0) * 0.18 + mod(uTime * 0.04 * (0.5 + aSeed.y), 1.4) * 0.14;
  p.z += cos(uTime * (0.26 + aSeed.z * 0.3) + aSeed.x * 15.0) * 0.22;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float dist = max(-mv.z, 0.2);
  float coc = abs(1.0 - uFocusDist / dist) * uAperture * 95.0;
  float baseSize = 2.2 + aSeed.x * 2.4;
  float size = clamp(baseSize + coc * 16.0, 2.2, 26.0);
  gl_PointSize = size;
  vAlpha = clamp((baseSize * baseSize) / (size * size), 0.06, 0.85) * (0.52 + 0.48 * sin(uTime * 1.3 + aSeed.w * 33.0));
  gl_Position = projectionMatrix * mv;
}
`;

const DUST_COC_FRAG = /* glsl */ `
precision highp float;
in float vAlpha;
out vec4 fragColor;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float disk = smoothstep(1.0, 0.54, sqrt(r2));
  float rim = exp(-pow((sqrt(r2) - 0.72) * 5.0, 2.0)) * 0.26;
  vec3 gold = vec3(1.55, 1.24, 0.72);
  fragColor = vec4(gold * (disk * 0.7 + rim) * vAlpha, 0.0);
}
`;

const WINDOW_SKY_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const WINDOW_SKY_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(11.7, 23.1);
    a *= 0.5;
  }
  return v;
}

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  // Warm golden afternoon garden sky + soft sunlit azure upper sky
  vec3 warmGold = vec3(1.25, 0.92, 0.54);
  vec3 skyBlue  = vec3(0.54, 0.74, 0.96);
  vec3 col = mix(warmGold, skyBlue, smoothstep(0.18, 0.92, y));

  // Sun disk glow outside middle-left arch window
  float dSun = length((vUv - vec2(0.32, 0.72)) * vec2(1.6, 1.0));
  col += vec3(1.6, 1.25, 0.72) * exp(-dSun * 4.2);

  // Swaying sunlit exterior tree foliage canopy
  vec2 sway = vec2(sin(uTime * 0.55) * 0.035, cos(uTime * 0.42) * 0.02);
  float leaves = fbm((vUv + sway) * vec2(8.5, 6.5));
  float canopyMask = smoothstep(0.46, 0.62, leaves + (0.42 - y) * 0.45);
  vec3 leafLit = vec3(0.26, 0.36, 0.16);
  vec3 leafShade = vec3(0.11, 0.17, 0.08);
  vec3 leafCol = mix(leafShade, leafLit, smoothstep(0.35, 0.75, vUv.y + leaves * 0.3));
  col = mix(col, leafCol, canopyMask * 0.85);

  fragColor = vec4(col, 1.0);
}
`;

export interface WarmRoomRig {
  scene: THREE.Scene;
  tableTopGroup: THREE.Group; // Origin at exact tabletop top plane (y = 0)
  keyLight: THREE.DirectionalLight;
  update: (t: number, camPos: THREE.Vector3) => void;
  dispose: () => void;
}

export function createWarmRoomRig(
  envMap: THREE.Texture,
  isSoftwareGl: boolean,
  options?: { dustCount?: number; focusDist?: number; aperture?: number },
): WarmRoomRig {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#EAD8BE');
  scene.environment = envMap;

  const sunDir = new THREE.Vector3(-0.36, 0.52, -0.77).normalize();

  // Calibrated three-point sunlight studio lighting with real PCFSoftShadowMap
  const keyLight = new THREE.DirectionalLight('#FFD699', 2.85);
  keyLight.position.set(-4.2, 6.4, -7.8);
  keyLight.castShadow = true;
  const sSize = isSoftwareGl ? 512 : 1024;
  keyLight.shadow.mapSize.set(sSize, sSize);
  keyLight.shadow.camera.near = 1.0;
  keyLight.shadow.camera.far = 22.0;
  keyLight.shadow.camera.left = -6.5;
  keyLight.shadow.camera.right = 6.5;
  keyLight.shadow.camera.top = 5.5;
  keyLight.shadow.camera.bottom = -4.5;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.018;
  scene.add(keyLight);

  const hemi = new THREE.HemisphereLight('#FFF3DC', '#8C6239', 1.15);
  scene.add(hemi);

  const warmBounce = new THREE.PointLight('#FFBD6B', 14, 18);
  warmBounce.position.set(2.4, 2.2, 3.2);
  scene.add(warmBounce);

  const oakMaps = createOakWoodMaps(512);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const plasterMat = new THREE.MeshStandardMaterial({
    color: '#EFE7D8',
    roughness: 0.88,
    metalness: 0.0,
  });
  const walnutMat = new THREE.MeshStandardMaterial({
    color: '#4E311B',
    map: oakMaps.map,
    normalMap: oakMaps.normalMap,
    roughnessMap: oakMaps.roughnessMap,
    roughness: 0.45,
    metalness: 0.06,
  });
  const oakTableMat = new THREE.MeshStandardMaterial({
    color: '#D8B384',
    map: oakMaps.map,
    normalMap: oakMaps.normalMap,
    roughnessMap: oakMaps.roughnessMap,
    roughness: 0.36,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#DFB356',
    roughness: 0.22,
    metalness: 0.92,
  });
  mats.push(plasterMat, walnutMat, oakTableMat, brassMat);

  // 1. Analytical Oak Plank Room Floor (y = -1.6)
  const floorGeo = new THREE.PlaneGeometry(18, 16);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: ROOM_FLOOR_VERT,
    fragmentShader: ROOM_FLOOR_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uSun: { value: sunDir },
      uCam: { value: new THREE.Vector3(0, 1.5, 4.5) },
    },
  });
  geos.push(floorGeo);
  mats.push(floorMat);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, -1.6, -0.5);
  scene.add(floorMesh);

  // 2. Enclosed Side Plaster Walls + Carved Oak Wainscoting Panels
  const sideWallGeo = new THREE.PlaneGeometry(14, 6.2);
  geos.push(sideWallGeo);
  const leftWall = new THREE.Mesh(sideWallGeo, plasterMat);
  leftWall.position.set(-7.5, 1.5, -0.5);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.receiveShadow = true;

  const rightWall = new THREE.Mesh(sideWallGeo, plasterMat);
  rightWall.position.set(7.5, 1.5, -0.5);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.receiveShadow = true;

  const ceilGeo = new THREE.PlaneGeometry(16, 14);
  ceilGeo.rotateX(Math.PI / 2);
  geos.push(ceilGeo);
  const ceiling = new THREE.Mesh(ceilGeo, plasterMat);
  ceiling.position.set(0, 4.6, -0.5);
  scene.add(leftWall, rightWall, ceiling);

  // Wainscoting along side walls
  const wainGeo = new THREE.BoxGeometry(0.08, 1.5, 13.8);
  geos.push(wainGeo);
  const wainL = new THREE.Mesh(wainGeo, walnutMat);
  wainL.position.set(-7.44, -0.85, -0.5);
  const wainR = new THREE.Mesh(wainGeo, walnutMat);
  wainR.position.set(7.44, -0.85, -0.5);
  scene.add(wainL, wainR);

  // Overhead exposed timber ceiling beams
  const beamGeo = new THREE.BoxGeometry(15.2, 0.24, 0.32);
  geos.push(beamGeo);
  for (let i = 0; i < 4; i++) {
    const beam = new THREE.Mesh(beamGeo, walnutMat);
    beam.position.set(0, 4.46, -4.0 + i * 2.4);
    scene.add(beam);
  }

  // 3. Back Wall with 3 Real Carved Arched Windows (z = -5.2) + Exterior Sunlit Garden Sky
  const backWallShape = new THREE.Shape();
  backWallShape.moveTo(-7.6, -1.6);
  backWallShape.lineTo(7.6, -1.6);
  backWallShape.lineTo(7.6, 4.6);
  backWallShape.lineTo(-7.6, 4.6);
  backWallShape.closePath();

  const archCenters = [-3.0, 0.0, 3.0];
  archCenters.forEach((ax) => {
    const hole = new THREE.Path();
    const hw = 0.92;
    hole.moveTo(ax - hw, -0.25);
    hole.lineTo(ax - hw, 2.05);
    hole.absarc(ax, 2.05, hw, Math.PI, 0, true);
    hole.lineTo(ax + hw, -0.25);
    hole.closePath();
    backWallShape.holes.push(hole);
  });

  const backWallGeo = new THREE.ExtrudeGeometry(backWallShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 28,
  });
  backWallGeo.translate(0, 0, -5.34);
  geos.push(backWallGeo);
  const backWallMesh = new THREE.Mesh(backWallGeo, plasterMat);
  backWallMesh.receiveShadow = true;
  scene.add(backWallMesh);

  // Dark walnut mullions & architraves inside each arched window
  const mullionVGeo = new THREE.BoxGeometry(0.05, 3.15, 0.06);
  const mullionHGeo = new THREE.BoxGeometry(1.86, 0.05, 0.06);
  const sillGeo = new THREE.BoxGeometry(2.08, 0.09, 0.42);
  geos.push(mullionVGeo, mullionHGeo, sillGeo);

  archCenters.forEach((ax) => {
    const mv = new THREE.Mesh(mullionVGeo, walnutMat);
    mv.position.set(ax, 1.38, -5.2);
    const mh1 = new THREE.Mesh(mullionHGeo, walnutMat);
    mh1.position.set(ax, 0.85, -5.2);
    const mh2 = new THREE.Mesh(mullionHGeo, walnutMat);
    mh2.position.set(ax, 1.98, -5.2);
    const sill = new THREE.Mesh(sillGeo, walnutMat);
    sill.position.set(ax, -0.28, -5.12);
    scene.add(mv, mh1, mh2, sill);
  });

  // Exterior sunlit afternoon sky + animated tree foliage outside the windows (z = -6.8)
  const extSkyGeo = new THREE.PlaneGeometry(18, 9);
  const extSkyMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: WINDOW_SKY_VERT,
    fragmentShader: WINDOW_SKY_FRAG,
    uniforms: { uTime: { value: 0 } },
  });
  geos.push(extSkyGeo);
  mats.push(extSkyMat);
  const extSky = new THREE.Mesh(extSkyGeo, extSkyMat);
  extSky.position.set(0, 1.8, -6.8);
  scene.add(extSky);

  // 4. Built-in Study Bookshelf on Right-Back Flank with Instanced Hardcover Books
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(5.45, -1.6, -4.3);
  shelfGroup.rotation.y = -0.35;
  const sideBoardGeo = new THREE.BoxGeometry(0.08, 3.6, 0.56);
  const shelfBoardGeo = new THREE.BoxGeometry(2.1, 0.06, 0.54);
  geos.push(sideBoardGeo, shelfBoardGeo);

  const sL = new THREE.Mesh(sideBoardGeo, walnutMat);
  sL.position.set(-1.05, 1.8, 0);
  const sR = new THREE.Mesh(sideBoardGeo, walnutMat);
  sR.position.set(1.05, 1.8, 0);
  shelfGroup.add(sL, sR);

  const bookCount = 68;
  const bookGeo = new THREE.BoxGeometry(0.068, 0.42, 0.36);
  const bookMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.62, metalness: 0.08 });
  geos.push(bookGeo);
  mats.push(bookMat);
  const booksInst = new THREE.InstancedMesh(bookGeo, bookMat, bookCount);
  booksInst.castShadow = true;
  const bookPalette = ['#1F3D34', '#5A2220', '#1C2B42', '#735329', '#384654', '#7C6C54'];
  const dummy = new THREE.Object3D();
  const colTmp = new THREE.Color();
  let bIdx = 0;
  for (let row = 0; row < 4; row++) {
    const sy = 0.52 + row * 0.82;
    const sb = new THREE.Mesh(shelfBoardGeo, walnutMat);
    sb.position.set(0, sy, 0);
    shelfGroup.add(sb);

    for (let slot = 0; slot < 17 && bIdx < bookCount; slot++) {
      const hScale = 0.8 + ((bIdx * 17) % 7) * 0.075;
      dummy.position.set(-0.9 + slot * 0.105, sy + 0.03 + 0.21 * hScale, 0.03);
      dummy.rotation.set(0, 0, slot === 16 ? -0.18 : 0);
      dummy.scale.set(0.85 + (bIdx % 3) * 0.16, hScale, 1);
      dummy.updateMatrix();
      booksInst.setMatrixAt(bIdx, dummy.matrix);
      colTmp.set(bookPalette[bIdx % bookPalette.length]);
      booksInst.setColorAt(bIdx, colTmp);
      bIdx++;
    }
  }
  booksInst.instanceMatrix.needsUpdate = true;
  if (booksInst.instanceColor) booksInst.instanceColor.needsUpdate = true;
  shelfGroup.add(booksInst);
  scene.add(shelfGroup);

  // 5. Terracotta Planter + Organic Swaying Foliage Leaves on Left-Back Flank
  const planterGroup = new THREE.Group();
  planterGroup.position.set(-5.25, -1.6, -3.7);
  const potProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.32, 0),
    new THREE.Vector2(0.42, 0.55),
    new THREE.Vector2(0.45, 0.72),
    new THREE.Vector2(0.40, 0.72),
    new THREE.Vector2(0.36, 0.58),
  ];
  const potGeo = new THREE.LatheGeometry(potProfile, 24);
  const potMat = new THREE.MeshStandardMaterial({ color: '#B46243', roughness: 0.78, metalness: 0.02 });
  geos.push(potGeo);
  mats.push(potMat);
  const potMesh = new THREE.Mesh(potGeo, potMat);
  potMesh.castShadow = true;
  planterGroup.add(potMesh);

  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.22, 0.35, 0.04, 0.85);
  leafShape.quadraticCurveTo(-0.20, 0.42, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 12);
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#3B5E34',
    roughness: 0.48,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  geos.push(leafGeo);
  mats.push(leafMat);

  const plantLeaves: THREE.Mesh[] = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const lf = new THREE.Mesh(leafGeo, leafMat);
    lf.position.set(Math.cos(a) * 0.08, 0.65 + (i % 3) * 0.14, Math.sin(a) * 0.08);
    lf.rotation.set(0.45 + (i % 4) * 0.14, a, 0);
    lf.scale.setScalar(0.85 + (i % 3) * 0.25);
    lf.castShadow = true;
    planterGroup.add(lf);
    plantLeaves.push(lf);
  }
  scene.add(planterGroup);

  // 6. Solid Chamfered Oak Study Desk / Long Table (Top surface strictly at y = 0!)
  const tableGeo = new THREE.BoxGeometry(9.2, 0.14, 3.6);
  const legGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.05, 0),
      new THREE.Vector2(0.07, 0.25),
      new THREE.Vector2(0.06, 0.9),
      new THREE.Vector2(0.095, 1.46),
    ],
    18,
  );
  geos.push(tableGeo, legGeo);

  const tableTopMesh = new THREE.Mesh(tableGeo, oakTableMat);
  tableTopMesh.position.set(0, -0.07, 0);
  tableTopMesh.receiveShadow = true;
  tableTopMesh.castShadow = true;
  scene.add(tableTopMesh);

  for (const lx of [-4.0, 4.0]) {
    for (const lz of [-1.35, 1.35]) {
      const leg = new THREE.Mesh(legGeo, walnutMat);
      leg.position.set(lx, -1.6, lz);
      leg.castShadow = true;
      scene.add(leg);
    }
  }

  // Brass architect reading lamp resting on back-left corner of desk
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-3.75, 0.0, -1.25);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.05, 24), brassMat);
  lampBase.position.y = 0.025;
  const lampStemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.04, 0),
    new THREE.Vector3(-0.1, 0.72, -0.06),
    new THREE.Vector3(0.32, 1.18, 0.14),
    new THREE.Vector3(0.62, 1.02, 0.22),
  ]);
  const lampStem = new THREE.Mesh(new THREE.TubeGeometry(lampStemCurve, 24, 0.024, 10, false), brassMat);
  const lampShade = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.08, 0.22),
        new THREE.Vector2(0.24, 0.0),
        new THREE.Vector2(0.22, 0.0),
        new THREE.Vector2(0.07, 0.20),
      ],
      24,
    ),
    brassMat,
  );
  lampShade.position.set(0.62, 0.86, 0.22);
  lampShade.rotation.z = -0.35;
  geos.push(lampBase.geometry, lampStem.geometry, lampShade.geometry);
  lampGroup.add(lampBase, lampStem, lampShade);
  scene.add(lampGroup);

  const tableTopGroup = new THREE.Group();
  tableTopGroup.position.set(0, 0, 0);
  scene.add(tableTopGroup);

  // 7. Volumetric Diagonal Sunbeams (3 shafts matching the 3 arched windows)
  const rayGeo = new THREE.PlaneGeometry(2.3, 8.8);
  const rayMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: GOD_RAY_VERT,
    fragmentShader: GOD_RAY_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.16 },
    },
  });
  geos.push(rayGeo);
  mats.push(rayMat);

  archCenters.forEach((ax, idx) => {
    const rayMesh = new THREE.Mesh(rayGeo, rayMat);
    rayMesh.position.set(ax + 0.65, 1.35, -2.45);
    rayMesh.rotation.set(0.74, -0.25, -0.22 + idx * 0.04);
    scene.add(rayMesh);
  });

  // 8. 1,050 Area-Conserving CoC Golden Dust Motes floating in warm sunbeams
  const dustCount = options?.dustCount ?? (isSoftwareGl ? 600 : 1050);
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeeds = new Float32Array(dustCount * 4);
  let seed = 31415;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (rand() - 0.5) * 10.5;
    dustPos[i * 3 + 1] = -0.4 + rand() * 3.8;
    dustPos[i * 3 + 2] = -4.2 + rand() * 7.8;
    dustSeeds[i * 4] = rand();
    dustSeeds[i * 4 + 1] = rand();
    dustSeeds[i * 4 + 2] = rand();
    dustSeeds[i * 4 + 3] = rand();
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeeds, 4));
  const dustMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: DUST_COC_VERT,
    fragmentShader: DUST_COC_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uFocusDist: { value: options?.focusDist ?? 3.8 },
      uAperture: { value: options?.aperture ?? 0.036 },
    },
  });
  geos.push(dustGeo);
  mats.push(dustMat);
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  const update = (t: number, camPos: THREE.Vector3) => {
    floorMat.uniforms.uTime.value = t;
    (floorMat.uniforms.uCam.value as THREE.Vector3).copy(camPos);
    extSkyMat.uniforms.uTime.value = t;
    rayMat.uniforms.uTime.value = t;
    dustMat.uniforms.uTime.value = t;

    plantLeaves.forEach((lf, idx) => {
      lf.rotation.z = Math.sin(t * 0.9 + idx * 0.8) * 0.05;
    });
  };

  return {
    scene,
    tableTopGroup,
    keyLight,
    update,
    dispose: () => {
      oakMaps.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
