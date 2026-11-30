import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { createBrushedMetalMaps, createIceBasaltMaps } from '../kits/pbrMaterials';
import {
  disposeObject3D,
  syncSceneFog,
  type CinemaScene,
  type PortalQuadPoints,
  type SceneUpdateParams,
} from './sceneContext';

const OCEAN_SKY_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.999, 1.0);
}
`;

/**
 * Split-Waterline Atmospheric Marine Sky & Deep Prussian Abyss Backdrop:
 * Upper half: crisp dawn-horizon cerulean/pale-gold sky;
 * Lower half: deep sapphire-Prussian underwater abyss with volumetric sun shafts.
 */
const OCEAN_SKY_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime;
uniform float uHorizonY;
out vec4 fragColor;

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  float split = smoothstep(uHorizonY - 0.055, uHorizonY + 0.055, y);

  // Above-water crisp oceanic dawn sky
  float aboveT = clamp((y - uHorizonY) / max(0.08, 1.0 - uHorizonY), 0.0, 1.0);
  vec3 skyHor = vec3(0.76, 0.87, 0.96);
  vec3 skyMid = vec3(0.28, 0.50, 0.76);
  vec3 skyTop = vec3(0.08, 0.20, 0.42);
  vec3 aboveCol = mix(skyHor, skyMid, smoothstep(0.0, 0.55, aboveT));
  aboveCol = mix(aboveCol, skyTop, smoothstep(0.45, 1.0, aboveT));

  // Warm golden dawn sun bloom on the right (2029 compounding apex side)
  float sunD = length((vUv - vec2(0.76, uHorizonY + 0.16)) * vec2(1.6, 1.0));
  aboveCol += vec3(0.88, 0.68, 0.28) * exp(-sunD * 3.8) * 0.45;

  // Below-water deep Prussian abyss with slanting underwater caustic sun-shafts
  float belowT = clamp((uHorizonY - y) / max(0.08, uHorizonY), 0.0, 1.0);
  vec3 shallowSea = vec3(0.07, 0.24, 0.44);
  vec3 deepAbyss  = vec3(0.015, 0.055, 0.145);
  vec3 belowCol = mix(shallowSea, deepAbyss, smoothstep(0.0, 0.85, belowT));

  float shaftA = exp(-pow((vUv.x - 0.28 - (uHorizonY - y) * 0.32 + sin(uTime * 0.5) * 0.02) * 14.0, 2.0));
  float shaftB = exp(-pow((vUv.x - 0.62 - (uHorizonY - y) * 0.26 - cos(uTime * 0.4) * 0.02) * 12.0, 2.0));
  belowCol += vec3(0.18, 0.46, 0.72) * (shaftA * 0.65 + shaftB * 0.85) * (1.0 - belowT) * 0.34;

  vec3 col = mix(belowCol, aboveCol, split);
  // Crisp sunlit waterline sheen band
  float rim = exp(-abs(y - uHorizonY) * 42.0);
  col += vec3(0.55, 0.78, 0.95) * rim * 0.28;

  fragColor = vec4(col, 1.0);
}
`;

const WATER_SURFACE_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uTime;
out vec2 vUv;
out float vWave;

void main() {
  vUv = uv;
  vec3 p = position;
  float w1 = sin(p.x * 0.55 + uTime * 1.45) * 0.14;
  float w2 = cos(p.y * 0.72 - uTime * 1.15) * 0.10;
  float w3 = sin((p.x - p.y) * 1.15 + uTime * 2.1) * 0.05;
  p.z += w1 + w2 + w3;
  vWave = w1 + w2 + w3;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const WATER_SURFACE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
in float vWave;
uniform float uTime;
out vec4 fragColor;

void main() {
  vec2 centered = (vUv - 0.5) * 2.0;
  float radial = length(centered);
  float crest = clamp(vWave * 2.2 + 0.5, 0.0, 1.0);

  vec3 seaDeep = vec3(0.02, 0.12, 0.26);
  vec3 seaLight = vec3(0.14, 0.38, 0.62);
  vec3 goldGlint = vec3(0.98, 0.84, 0.42);

  vec3 col = mix(seaDeep, seaLight, crest);
  float shimmer = pow(max(0.0, sin(vUv.x * 58.0 + uTime * 2.4) * cos(vUv.y * 44.0 - uTime * 1.8)), 4.0);
  col += goldGlint * shimmer * smoothstep(0.25, 0.92, vUv.x) * 0.48;

  float edgeFade = smoothstep(1.0, 0.28, radial);
  fragColor = vec4(col, edgeFade * 0.32);
}
`;

/**
 * Multi-tier chamfered beveled hexagonal growth pillar (Macro -> Meso -> Micro, zero bare boxes)
 */
function createCompoundingPillar(
  height: number,
  radius: number,
  bodyMat: THREE.Material,
  goldMat: THREE.Material,
  glowMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();

  const hex = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) hex.moveTo(x, y);
    else hex.lineTo(x, y);
  }
  hex.closePath();

  const shaftGeo = new THREE.ExtrudeGeometry(hex, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  shaftGeo.rotateX(-Math.PI / 2);
  const shaft = new THREE.Mesh(shaftGeo, bodyMat);
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  // Brass collar flange at waterline + gleaming 24K golden cap ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.08, 0.032, 10, 24), goldMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.06;
  collar.castShadow = true;

  const crown = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.88, 0.028, 10, 24), glowMat);
  crown.rotation.x = Math.PI / 2;
  crown.position.y = height + 0.04;
  g.add(collar, crown);

  return g;
}

/**
 * Sculpted Inverted Glacial-Ice & Volcanic-Basalt Iceberg Spire plunging into the abyss (y < 0)
 */
function createInvertedIcebergSpire(
  depth: number,
  radius: number,
  seed: number,
  iceMat: THREE.Material,
  rimMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const tiers = [
    { scale: 1.0, len: depth * 0.38, y: 0 },
    { scale: 0.72, len: depth * 0.34, y: -depth * 0.32 },
    { scale: 0.42, len: depth * 0.36, y: -depth * 0.62 },
  ];

  tiers.forEach((tier, tIdx) => {
    const shape = new THREE.Shape();
    const sides = 7;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const jitter = 0.74 + Math.sin(i * 2.9 + seed * 1.7 + tIdx * 1.3) * 0.28;
      const px = Math.cos(a) * radius * tier.scale * jitter;
      const py = Math.sin(a) * radius * tier.scale * jitter * 0.88;
      if (i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: tier.len,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.065,
      bevelSegments: 2,
    });
    // Extrude downward into -Y abyss
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, iceMat);
    mesh.position.y = tier.y;
    mesh.rotation.y = seed + tIdx * 0.6;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  });

  // Translucent waterline ice-shelf collar
  const shelf = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.92, 0.025, 10, 32), rimMat);
  shelf.rotation.x = Math.PI / 2;
  shelf.position.y = -0.05;
  g.add(shelf);

  return g;
}

/**
 * S22: 1.0° 格局分叉 · 冰山海洋 (03:32 - 03:42)
 * Split-waterline 3D Iceberg Ocean scene:
 * - Above water: 14 sculpted 24K gold & ivory-marble compounding growth pillars soaring exponentially
 *   from the 2026 1.0° origin to the 2029 apex, linked by a glowing golden compounding ribbon.
 * - Below water: Massive inverted glacial-ice & basalt iceberg spires (`createIceBasaltMaps`) plunging
 *   into the Prussian ocean abyss, revealing both hidden structural moats & stagnant divergence depth.
 * - Exposes getPortalQuad() on the 2029 golden apex frame for projective portal transition into S23.
 */
export function createS22OneDegreeDivergence(gfx: GfxKernel): CinemaScene {
  const marineEnv = gfx.createGradientEnvMap(
    '#CBE4FA',
    '#1D4B7A',
    '#051024',
    new THREE.Vector3(0.62, 0.55, 0.45),
    '#FFE6A3',
    1.25,
  );

  const scene = new THREE.Scene();
  scene.environment = marineEnv;

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 120);
  camera.filmGauge = 36;
  camera.setFocalLength(34);

  const skyMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: OCEAN_SKY_VERT,
    fragmentShader: OCEAN_SKY_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uHorizonY: { value: 0.47 },
    },
    depthTest: false,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  // Lighting with real shadows
  const key = new THREE.DirectionalLight('#fff2cf', 2.9);
  key.position.set(10, 14, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 42;
  key.shadow.camera.left = -12;
  key.shadow.camera.right = 12;
  key.shadow.camera.top = 10;
  key.shadow.camera.bottom = -10;
  key.shadow.bias = -0.0005;
  scene.add(key);

  const abyssRim = new THREE.DirectionalLight('#38bdf8', 1.65);
  abyssRim.position.set(-9, -6, 7);
  scene.add(abyssRim);

  scene.add(new THREE.HemisphereLight('#bae6fd', '#081b36', 0.85));

  const metalMaps = createBrushedMetalMaps(512);
  const iceMaps = createIceBasaltMaps(512);
  iceMaps.map.repeat.set(2, 2);
  iceMaps.normalMap.repeat.set(2, 2);
  iceMaps.roughnessMap.repeat.set(2, 2);

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#F2C75C',
    emissive: '#9A6312',
    emissiveIntensity: 0.22,
    metalness: 0.94,
    roughness: 0.18,
    normalMap: metalMaps.normalMap,
    roughnessMap: metalMaps.roughnessMap,
  });

  const marbleMat = new THREE.MeshStandardMaterial({
    color: '#F4F1EA',
    metalness: 0.22,
    roughness: 0.28,
    normalMap: metalMaps.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
  });

  const goldGlowMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
  const iceRimMat = new THREE.MeshBasicMaterial({ color: '#7DD3FC', transparent: true, opacity: 0.7 });

  const iceBasaltMat = new THREE.MeshStandardMaterial({
    map: iceMaps.map,
    normalMap: iceMaps.normalMap,
    roughnessMap: iceMaps.roughnessMap,
    color: '#6BB8E8',
    metalness: 0.38,
    roughness: 0.26,
    emissive: '#062040',
    emissiveIntensity: 0.45,
    flatShading: true,
  });

  const world = new THREE.Group();
  scene.add(world);

  // Translucent Animated Split-Waterline Ocean Plane at y = 0
  const waterMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: WATER_SURFACE_VERT,
    fragmentShader: WATER_SURFACE_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(46, 32, 48, 36), waterMat);
  waterPlane.rotation.x = -Math.PI / 2;
  waterPlane.position.y = 0;
  waterPlane.renderOrder = 2;
  world.add(waterPlane);

  // 14 Compounding Above-Water Golden Pillars (left 2026 -> right 2029 exponential climb)
  // paired with deep Inverted Glacial Iceberg Spires beneath the waterline!
  const pillarCount = 14;
  const pillars: Array<{ above: THREE.Group; below: THREE.Group; targetScaleY: number; at: number }> = [];
  const upperCurvePts: THREE.Vector3[] = [];
  const lowerCurvePts: THREE.Vector3[] = [];

  for (let i = 0; i < pillarCount; i++) {
    const u = i / (pillarCount - 1);
    const x = -5.4 + u * 10.6;
    const z = Math.sin(u * Math.PI * 1.4) * 0.75 - (1 - u) * 0.5;
    const aboveH = 0.42 + Math.pow(u, 2.2) * 3.45;
    const belowD = 1.05 + Math.pow(u, 1.45) * 3.85;
    const rad = 0.23 + u * 0.13;

    const isHeroGold = i >= pillarCount - 4 || i % 3 === 0;
    const above = createCompoundingPillar(
      aboveH,
      rad,
      isHeroGold ? goldMat : marbleMat,
      goldMat,
      goldGlowMat,
    );
    above.position.set(x, 0, z);
    world.add(above);

    const below = createInvertedIcebergSpire(belowD, rad * 1.45, i * 1.37 + 0.5, iceBasaltMat, iceRimMat);
    below.position.set(x, 0, z - 0.15);
    world.add(below);

    upperCurvePts.push(new THREE.Vector3(x, aboveH + 0.18, z));
    lowerCurvePts.push(new THREE.Vector3(x, -0.35 - Math.pow(u, 1.65) * 2.55, z + 0.55));
    pillars.push({ above, below, targetScaleY: 1.0, at: 0.55 + u * 3.8 });
  }

  // Luminous 24K Gold Exponential Compounding Trajectory Ribbon above water
  const upperCurve = new THREE.CatmullRomCurve3(upperCurvePts);
  const upperTubeGeo = new THREE.TubeGeometry(upperCurve, 96, 0.055, 10, false);
  const upperRibbon = new THREE.Mesh(upperTubeGeo, goldGlowMat);
  world.add(upperRibbon);

  // Dashed/Cool Underwater Divergence Curve tracing stagnant involution depth
  const lowerCurve = new THREE.CatmullRomCurve3(lowerCurvePts);
  const lowerTubeGeo = new THREE.TubeGeometry(lowerCurve, 72, 0.032, 8, false);
  const lowerRibbon = new THREE.Mesh(
    lowerTubeGeo,
    new THREE.MeshBasicMaterial({ color: '#7DD3FC', transparent: true, opacity: 0.72 }),
  );
  world.add(lowerRibbon);

  // 2029 Golden Portal Gate Frame hovering squarely in upper-right frame (used by outgoing `portal` transition!)
  const portalGroup = new THREE.Group();
  const apexPt = upperCurvePts[upperCurvePts.length - 2];
  portalGroup.position.set(apexPt.x - 0.55, apexPt.y - 1.35, apexPt.z + 1.05);
  const portalW = 2.35;
  const portalH = 1.5;
  const pFrame = new THREE.Shape();
  pFrame.moveTo(-portalW * 0.5, -portalH * 0.5);
  pFrame.lineTo(portalW * 0.5, -portalH * 0.5);
  pFrame.lineTo(portalW * 0.5, portalH * 0.5);
  pFrame.lineTo(-portalW * 0.5, portalH * 0.5);
  pFrame.closePath();
  const pHole = new THREE.Path();
  pHole.moveTo(-portalW * 0.44, -portalH * 0.42);
  pHole.lineTo(portalW * 0.44, -portalH * 0.42);
  pHole.lineTo(portalW * 0.44, portalH * 0.42);
  pHole.lineTo(-portalW * 0.44, portalH * 0.42);
  pHole.closePath();
  pFrame.holes.push(pHole);
  const portalFrameMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(pFrame, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 }),
    goldMat,
  );
  portalFrameMesh.castShadow = true;
  portalGroup.add(portalFrameMesh);
  world.add(portalGroup);

  // 180 Underwater Caustic Dust Motes & Air-Layer Golden Sparkles
  const moteCount = gfx.isSoftwareGl ? 100 : 180;
  const moteGeo = new THREE.OctahedronGeometry(0.042, 0);
  const moteMat = new THREE.MeshBasicMaterial({ color: '#BAE6FD', transparent: true, opacity: 0.72 });
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  world.add(motes);
  const dummy = new THREE.Object3D();

  const projVec = new THREE.Vector3();

  return {
    id: 'S22',
    getCameraRange: () => ({ near: 0.1, far: 120 }),
    getPortalQuad(): PortalQuadPoints | undefined {
      portalGroup.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      const hw = portalW * 0.44;
      const hh = portalH * 0.42;
      const corners = [
        new THREE.Vector3(-hw, -hh, 0.05),
        new THREE.Vector3(hw, -hh, 0.05),
        new THREE.Vector3(hw, hh, 0.05),
        new THREE.Vector3(-hw, hh, 0.05),
      ];
      const pts: number[] = [];
      for (const c of corners) {
        projVec.copy(c).applyMatrix4(portalGroup.matrixWorld).project(camera);
        pts.push(clamp(projVec.x * 0.5 + 0.5, 0.05, 0.95), clamp(projVec.y * 0.5 + 0.5, 0.05, 0.95));
      }
      return pts as PortalQuadPoints;
    },
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      skyMat.uniforms.uTime.value = t;
      waterMat.uniforms.uTime.value = t;

      camera.aspect = width / Math.max(1, height);

      // Full-duration split-waterline crane sweep: glides from 2026 origin across waterline
      // revealing both above-water golden compounding climb & below-water inverted glacial icebergs!
      const sweep = smoothstep(0.0, profile.durationSec, t);
      const camX = THREE.MathUtils.lerp(-2.8, 1.8, sweep) + Math.sin(t * 0.35) * 0.24;
      const camY = THREE.MathUtils.lerp(0.65, -0.05, smoothstep(0.0, 5.5, t)) + smoothstep(6.2, 10.5, t) * 0.65;
      const camZ = THREE.MathUtils.lerp(15.6, 13.4, sweep);
      camera.position.set(camX, camY, camZ);
      camera.lookAt(THREE.MathUtils.lerp(-0.6, 0.9, sweep), 0.1, 0);
      camera.updateProjectionMatrix();

      // Sync sky split horizon with camera elevation angle
      skyMat.uniforms.uHorizonY.value = clamp(0.50 - camY * 0.055, 0.42, 0.58);

      // Animate compounding pillars & inverted icebergs emerging sequentially along 2026 -> 2029
      pillars.forEach((p, idx) => {
        const sp = evalSpringStep(Math.max(0, t - p.at), 'monolith');
        const sy = Math.max(0.01, clamp(sp, 0, 1.05));
        p.above.scale.set(1, sy, 1);
        p.below.scale.set(1, sy, 1);
        p.below.position.y = Math.sin(t * 1.1 + idx * 0.5) * 0.05;
      });

      const ribP = smoothstep(0.65, 5.8, t);
      upperTubeGeo.setDrawRange(0, Math.floor(ribP * (upperTubeGeo.index?.count ?? 0)));
      lowerTubeGeo.setDrawRange(0, Math.floor(ribP * (lowerTubeGeo.index?.count ?? 0)));

      // Portal frame illuminates cleanly as we approach 2029 apex
      const portalSp = evalSpringStep(Math.max(0, t - 5.6), 'precision');
      portalGroup.scale.setScalar(Math.max(0.01, clamp(portalSp, 0, 1.05)));
      portalGroup.rotation.y = -0.22 + Math.sin(t * 0.6) * 0.06;

      // Drift underwater caustic particles & sunlit marine air motes
      for (let i = 0; i < moteCount; i++) {
        const mx = ((i * 1.93) % 18) - 9;
        const isUnder = i % 3 !== 0;
        const my = isUnder
          ? -0.4 - ((i * 0.71 + t * 0.35) % 4.6)
          : 0.4 + ((i * 0.63 + t * 0.28) % 4.2);
        const mz = ((i * 2.37) % 10) - 5;
        dummy.position.set(mx + Math.sin(t * 0.8 + i) * 0.22, my, mz);
        const pulse = 0.55 + 0.45 * Math.sin(t * 2.8 + i);
        dummy.scale.setScalar(pulse);
        dummy.updateMatrix();
        motes.setMatrixAt(i, dummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;

      g.renderer.render(scene, camera);

      if (t > 0.75) sfx.cueOnce('S22_draw', 'whoosh', 0, 0.78);
      if (t > 3.0) sfx.cueOnce('S22_tick', 'slot_tick', 1, 0.85);
      if (t > 5.6) sfx.cueOnce('S22_gap', 'crystal_ping', 2, 0.95);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S22_hdr',
          text: '1.0° 格局分叉 · 未来 2–3 年复利撕开代际天堑',
          x: 960,
          y: 88,
          size: 50,
          font: 'F1',
          sculpt: 'bevel_gold',
          color: '#FEF08A',
          badgeFill: 'rgba(6, 20, 48, 0.62)',
          badgeBorder: 'rgba(250, 204, 21, 0.55)',
        },
        t,
      );

      // Year progression anchors along bottom ocean abyss
      const years = [
        { y: '2026 · 起点 1.0°', x: 270, at: 0.7 },
        { y: '2027 · 生态分层', x: 730, at: 2.2 },
        { y: '2028 · 复利加速', x: 1190, at: 3.7 },
        { y: '2029 · 代际终局', x: 1650, at: 5.2 },
      ];
      years.forEach((yr, idx) => {
        const a = smoothstep(yr.at, yr.at + 0.45, t);
        if (a > 0.02) {
          overlay.drawBlock(
            {
              id: `S22_y${idx}`,
              text: yr.y,
              x: yr.x,
              y: 925,
              size: 26,
              font: 'F5',
              color: idx === 3 ? '#FDE047' : '#DBEAFE',
              badgeFill: 'rgba(8, 22, 52, 0.82)',
              badgeBorder: idx === 3 ? '#FDE047' : '#38BDF8',
              alpha: a,
            },
            t,
          );
        }
      });

      // Above-water Golden Compounding Callout
      const spUp = evalSpringStep(Math.max(0, t - 4.0), 'precision');
      if (spUp > 0.02) {
        overlay.drawBlock(
          {
            id: 'S22_upper',
            text: '水上复利柱阵 · 全球合规出海 × 企业级 AI',
            x: 1380,
            y: 230,
            size: 34,
            font: 'F2',
            color: '#FEF08A',
            emblem: 'arrow_up',
            emblemColor: '#FEF08A',
            badgeFill: 'rgba(8, 24, 58, 0.82)',
            badgeBorder: '#FACC15',
            alpha: clamp(spUp * 1.35, 0, 1),
          },
          t,
        );
      }

      // Below-water Iceberg Abyss Callout
      const spLo = smoothstep(4.8, 5.4, t);
      if (spLo > 0.02) {
        overlay.drawBlock(
          {
            id: 'S22_lower',
            text: '水下冰山深渊 · 27 载深层底盘 vs 存量惯性下坠',
            x: 560,
            y: 775,
            size: 30,
            font: 'F4',
            color: '#BAE6FD',
            badgeFill: 'rgba(6, 18, 42, 0.84)',
            badgeBorder: 'rgba(56, 189, 248, 0.55)',
            alpha: spLo,
          },
          t,
        );
      }
    },
    dispose() {
      metalMaps.dispose();
      iceMaps.dispose();
      marineEnv.dispose();
      disposeObject3D(scene);
    },
  };
}
