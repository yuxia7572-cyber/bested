import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { createBrushedMetalMaps } from '../kits/pbrMaterials';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

const STORM_SKY_VERT = /* glsl */ `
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
 * Cyberpunk Tempest Marine Abyss Sky with Violet Storm Clouds & Crimson Horizon Lightning
 */
const STORM_SKY_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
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

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  vec3 zenith  = vec3(0.04, 0.02, 0.09);
  vec3 storm   = vec3(0.14, 0.05, 0.22);
  vec3 crimson = vec3(0.42, 0.07, 0.18);

  vec3 col = mix(crimson, storm, smoothstep(0.05, 0.48, y));
  col = mix(col, zenith, smoothstep(0.42, 1.0, y));

  // Rolling turbulent storm clouds lit from beneath by crimson warning glow
  float cl = vnoise(vec2(vUv.x * 5.2 + uTime * 0.14, vUv.y * 4.2)) * 0.6
           + vnoise(vec2(vUv.x * 11.0 - uTime * 0.22, vUv.y * 9.0)) * 0.4;
  col += vec3(0.32, 0.08, 0.26) * smoothstep(0.45, 0.85, cl) * smoothstep(0.15, 0.85, y) * 0.55;

  // Periodic subtle distant sheet lightning flash across upper storm horizon
  float flash = pow(max(0.0, sin(uTime * 2.7) * sin(uTime * 6.3)), 8.0);
  col += vec3(0.65, 0.48, 0.95) * flash * smoothstep(0.25, 0.75, y) * 0.35;

  fragColor = vec4(col, 1.0);
}
`;

const STORM_SEA_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uTime;
out vec2 vUv;
out float vWaveH;

void main() {
  vUv = uv;
  vec3 pos = position;
  float w1 = sin(pos.x * 0.65 + uTime * 2.2) * 0.22;
  float w2 = cos(pos.y * 0.55 - uTime * 1.8) * 0.18;
  float w3 = sin((pos.x + pos.y) * 1.1 + uTime * 3.1) * 0.09;
  pos.z += w1 + w2 + w3;
  vWaveH = w1 + w2 + w3;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const STORM_SEA_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
in float vWaveH;
uniform float uTime;
out vec4 fragColor;

void main() {
  vec3 trough = vec3(0.03, 0.015, 0.07);
  vec3 crest  = vec3(0.22, 0.06, 0.24);
  vec3 foam   = vec3(0.95, 0.32, 0.48);

  float hNorm = clamp(vWaveH * 1.4 + 0.5, 0.0, 1.0);
  vec3 col = mix(trough, crest, hNorm);
  // Crimson-violet bioluminescent surf crests
  col = mix(col, foam, smoothstep(0.76, 0.98, hNorm) * 0.55);

  float dist = length((vUv - 0.5) * 2.0);
  col = mix(col, vec3(0.14, 0.05, 0.20), smoothstep(0.45, 1.0, dist) * 0.78);
  fragColor = vec4(col, 1.0);
}
`;

/**
 * Stratified Basalt Sea-Stack Reef Cliff Sculpture (Multi-tier beveled ExtrudeGeometry — ZERO 6-sided cones!)
 */
function createBasaltSeaStack(seed: number, rockMat: THREE.Material, crimsonMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();

  // 3 stacked organic stratified obsidian rock ledges rising like real volcanic sea-stacks
  const tiers = [
    { scale: 1.0, h: 1.75, y: 0 },
    { scale: 0.74, h: 1.55, y: 1.5 },
    { scale: 0.45, h: 1.35, y: 2.85 },
  ];

  tiers.forEach((tier, tIdx) => {
    const shape = new THREE.Shape();
    const pts = 9;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const r = (0.72 + Math.sin(i * 3.1 + seed * 1.9 + tIdx) * 0.28) * tier.scale;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r * 0.85;
      if (i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: tier.h,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.1,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, rockMat);
    mesh.position.y = tier.y;
    mesh.rotation.y = seed + tIdx * 0.55;
    g.add(mesh);
  });

  // Floating Cyberpunk Holographic Crimson Containment Rings encircling the volcanic sea-stack!
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.026, 12, 56), crimsonMat);
  ring1.rotation.x = Math.PI * 0.5 + 0.12;
  ring1.position.y = 2.4;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.02, 12, 48), crimsonMat);
  ring2.rotation.x = Math.PI * 0.5 - 0.16;
  ring2.position.y = 3.55;
  g.add(ring1, ring2);

  return g;
}

/**
 * S17: 四大跨国合规暗礁 (02:40 - 02:50)
 * Artistic Reconstruction: Cyberpunk Storm-Ocean Obsidian Sea-Stack Cliffs erupting from animated
 * turbulent dark-violet ocean waves, ringed by crimson holographic containment halos & slanting storm rain.
 */
export function createS17ComplianceReefs(gfx: GfxKernel): CinemaScene {
  const scene = new THREE.Scene();
  scene.environment = gfx.envMap;

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 110);
  camera.filmGauge = 36;
  camera.setFocalLength(34);

  const skyMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: STORM_SKY_VERT,
    fragmentShader: STORM_SKY_FRAG,
    uniforms: { uTime: { value: 0 } },
    depthTest: false,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  scene.add(new THREE.AmbientLight('#4c1d95', 0.85));
  const redKey = new THREE.DirectionalLight('#fb7185', 3.0);
  redKey.position.set(-5, 9, 6);
  redKey.castShadow = true;
  redKey.shadow.mapSize.set(1024, 1024);
  scene.add(redKey);
  const violetRim = new THREE.PointLight('#c084fc', 26, 34);
  violetRim.position.set(6, 4, 4);
  scene.add(violetRim);

  const maps = createBrushedMetalMaps(512);

  // Genuine animated turbulent dark storm-ocean shader surface (zero wireframe plane!)
  const seaMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: STORM_SEA_VERT,
    fragmentShader: STORM_SEA_FRAG,
    uniforms: { uTime: { value: 0 } },
  });
  const seaGeo = new THREE.PlaneGeometry(54, 46, 56, 48);
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -2.35;
  scene.add(sea);

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#190E29',
    emissive: '#6B0F2A',
    emissiveIntensity: 0.24,
    metalness: 0.62,
    roughness: 0.36,
    normalMap: maps.normalMap,
    flatShading: true,
  });
  const crimsonMat = new THREE.MeshBasicMaterial({ color: '#FB7185' });

  // 4 Towering Stratified Obsidian Sea-Stacks
  const reefs: Array<{ group: THREE.Group; baseX: number; baseZ: number }> = [];
  const xs = [-4.6, -1.55, 1.55, 4.6];
  const zs = [-0.5, 0.55, 0.55, -0.5];

  xs.forEach((x, idx) => {
    const stack = createBasaltSeaStack(idx * 2.3 + 1.1, rockMat, crimsonMat);
    stack.position.set(x, -6.2, zs[idx]);
    scene.add(stack);
    reefs.push({ group: stack, baseX: x, baseZ: zs[idx] });
  });

  // 160 Slanting Silver-Crimson Cyberpunk Storm Rain Streaks
  const rainCount = 160;
  const rainGeo = new THREE.BoxGeometry(0.014, 0.95, 0.014);
  const rainMat = new THREE.MeshBasicMaterial({ color: '#E9D5FF', transparent: true, opacity: 0.42 });
  const rain = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
  scene.add(rain);
  const dummy = new THREE.Object3D();

  return {
    id: 'S17',
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      skyMat.uniforms.uTime.value = t;
      seaMat.uniforms.uTime.value = t;
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();

      reefs.forEach((r, idx) => {
        const at = 0.65 + idx * 1.4;
        const sp = evalSpringStep(Math.max(0, t - at), 'heavy');
        r.group.position.y = -6.2 + clamp(sp, 0, 1.05) * 3.85;
        // Gently spin the floating holographic crimson containment rings
        const ringA = r.group.children[3];
        const ringB = r.group.children[4];
        if (ringA) ringA.rotation.z = t * (0.65 + idx * 0.12);
        if (ringB) ringB.rotation.z = -t * (0.85 + idx * 0.1);
      });

      // Driving storm rain streaks
      for (let i = 0; i < rainCount; i++) {
        const rx = ((i * 2.13) % 18) - 9;
        const ry = 5.5 - ((i * 0.71 + t * 14.5) % 9.5);
        const rz = -4 + ((i * 1.49) % 12);
        dummy.position.set(rx, ry, rz);
        dummy.rotation.set(0, 0, 0.18);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        rain.setMatrixAt(i, dummy.matrix);
      }
      rain.instanceMatrix.needsUpdate = true;

      camera.position.set(Math.sin(t * 0.35) * 1.35, 1.85, 11.6 - smoothstep(0.5, 9.2, t) * 1.65);
      camera.lookAt(0, 0.15, 0);

      g.renderer.render(scene, camera);

      if (t > 0.75) sfx.cueOnce('S17_r1', 'slam_impact', 0, 0.95);
      if (t > 2.2) sfx.cueOnce('S17_r2', 'slam_impact', 1, 0.95);
      if (t > 3.65) sfx.cueOnce('S17_r3', 'slam_impact', 2, 0.95);
      if (t > 5.1) sfx.cueOnce('S17_r4', 'slam_impact', 3, 1.0);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S17_hdr',
          text: '盲目出海必触礁 · 四大跨国合规生死红线',
          x: 960,
          y: 92,
          size: 52,
          font: 'F1',
          sculpt: 'bevel_crimson',
          motion: 'tremor',
          motionIntensity: 0.32,
        },
        t,
      );

      // 4 crisp open editorial callouts framed with generous left/right safe margins
      const coords = [
        { x: 525, y: 315, at: 0.85 },
        { x: 1395, y: 315, at: 2.25 },
        { x: 525, y: 740, at: 3.65 },
        { x: 1395, y: 740, at: 5.05 },
      ];

      FACTS.compliance.reefs.forEach((reef, idx) => {
        const c = coords[idx];
        const sp = evalSpringStep(Math.max(0, t - c.at), 'heavy');
        if (sp > 0.02) {
          overlay.drawBlock(
            {
              id: `S17_reef_${reef.code}`,
              text: `${reef.code} · ${reef.title}  ${reef.date}`,
              x: c.x,
              y: c.y,
              size: 31,
              font: 'F2',
              color: '#FECDD3',
              emblem: 'shield',
              emblemColor: '#FB7185',
              badgeFill: 'rgba(18, 8, 30, 0.56)',
              badgeBorder: '#F43F5E',
              alpha: clamp(sp * 1.4, 0, 1),
              scaleX: 0.85 + sp * 0.15,
              scaleY: 0.85 + sp * 0.15,
            },
            t,
          );
          overlay.drawBlock(
            {
              id: `S17_det_${reef.code}`,
              text: reef.detail,
              x: c.x,
              y: c.y + 66,
              size: 25,
              font: 'F4',
              color: '#F8FAFC',
              alpha: clamp(sp * 1.2, 0, 1),
            },
            t,
          );
        }
      });
    },
    dispose() {
      maps.dispose();
      disposeObject3D(scene);
    },
  };
}
