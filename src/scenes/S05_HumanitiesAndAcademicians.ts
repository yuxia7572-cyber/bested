import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { createSpatialSculptedPlaque } from '../core/type';
import { FACTS } from '../data/facts';
import { createBrushedMetalMaps } from '../kits/pbrMaterials';
import { createBronzeArmillarySphere, createMoonGatePavilion } from '../kits/sculpturalModels';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

const MIST_SKY_VERT = /* glsl */ `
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
 * Poetic Jiangnan Moonlit Ink-Pine & Warm Dawn-Mist Sky Dome
 * Eliminates the flat green backdrop with rich atmospheric depth, warm moonlight halo, and silk mist.
 */
const MIST_SKY_FRAG = /* glsl */ `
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
  // Deep ink-pine mountain zenith -> misty jade twilight -> warm moonlit amber-ivory horizon
  vec3 zenith  = vec3(0.025, 0.085, 0.095);
  vec3 midJade = vec3(0.055, 0.195, 0.185);
  vec3 dawnFog = vec3(0.48, 0.42, 0.30);

  vec3 col = mix(dawnFog, midJade, smoothstep(0.06, 0.54, y));
  col = mix(col, zenith, smoothstep(0.45, 1.0, y));

  // Distant misty Jiangnan mountain silhouettes layered subtly along horizon
  float m1 = 0.25 + 0.065 * sin(vUv.x * 5.2 + 0.8) + 0.03 * sin(vUv.x * 13.0);
  float m2 = 0.19 + 0.045 * cos(vUv.x * 7.4 - 0.5) + 0.02 * sin(vUv.x * 19.0);
  col = mix(col, vec3(0.04, 0.13, 0.13), smoothstep(m1 + 0.02, m1 - 0.02, y) * 0.55);
  col = mix(col, vec3(0.025, 0.09, 0.09), smoothstep(m2 + 0.015, m2 - 0.015, y) * 0.65);

  // Warm translucent full-moon lantern glow framed behind the moon-gates
  vec2 moonPos = vec2(0.36, 0.52);
  float dMoon = length((vUv - moonPos) * vec2(1.77, 1.0));
  col += vec3(0.95, 0.84, 0.60) * (exp(-dMoon * 4.2) * 0.48 + exp(-dMoon * 12.0) * 0.35);

  // Drifting horizontal silk mist
  float wisp = vnoise(vec2(vUv.x * 4.5 - uTime * 0.08, vUv.y * 9.0));
  col += vec3(0.34, 0.38, 0.32) * wisp * smoothstep(0.55, 0.12, y) * 0.25;

  fragColor = vec4(col, 1.0);
}
`;

const WATER_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
out vec2 vUv;
out vec3 vWorldPos;
void main() {
  vUv = uv;
  vWorldPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const WATER_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
in vec3 vWorldPos;
uniform float uTime;
out vec4 fragColor;

void main() {
  vec2 p = (vUv - 0.5) * 28.0;
  // Concentric raindrop & moonlight ripples across dark mirror ink-water
  float r1 = sin(length(p - vec2(-2.2, 2.5)) * 4.2 - uTime * 2.4) * exp(-length(p - vec2(-2.2, 2.5)) * 0.22);
  float r2 = sin(length(p - vec2(1.4, -1.2)) * 5.0 - uTime * 2.1 + 1.7) * exp(-length(p - vec2(1.4, -1.2)) * 0.25);
  float ripple = (r1 + r2) * 0.5;

  vec3 base = vec3(0.02, 0.085, 0.082);
  // Shimmering reflected golden moonlight column across courtyard water
  float path = exp(-pow((p.x + 1.8) * 0.28 + ripple * 0.35, 2.0));
  vec3 goldRefl = vec3(0.82, 0.66, 0.36) * path * (0.28 + 0.16 * sin(p.y * 3.5 + uTime * 2.0));
  vec3 col = base + goldRefl + vec3(0.12, 0.28, 0.24) * max(ripple, 0.0) * 0.28;

  // Distance fog blend into horizon mist
  float dist = length(p);
  col = mix(col, vec3(0.09, 0.20, 0.19), smoothstep(6.0, 14.0, dist) * 0.72);
  fragColor = vec4(col, 0.94);
}
`;

/**
 * S05: 6+1 人文商学与 2026 长江医创领航者 (00:40 - 00:50)
 * Poetic Eastern Architectural Reconstruction:
 * Jiangnan Misty Water-Courtyard with 6 Beveled Circular Moon-Gate Pavilions (飞檐翘角),
 * Dark Ink-Water Rain Ripples, Sculpted Bronze Armillary Sphere (浑天仪), and Floating Silk Lanterns.
 */
export function createS05HumanitiesAndAcademicians(gfx: GfxKernel): CinemaScene {
  const scene = new THREE.Scene();
  scene.environment = gfx.envMap;

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 90);
  camera.filmGauge = 36;
  camera.setFocalLength(36);

  const skyMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: MIST_SKY_VERT,
    fragmentShader: MIST_SKY_FRAG,
    uniforms: { uTime: { value: 0 } },
    depthTest: false,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  const key = new THREE.DirectionalLight('#ffdca2', 2.2);
  key.position.set(5, 9, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0005;
  scene.add(key);

  const moonRim = new THREE.DirectionalLight('#6ee7b7', 1.6);
  moonRim.position.set(-7, 6, -8);
  scene.add(moonRim);

  const lanternGlow = new THREE.PointLight('#fbbf24', 22, 18);
  lanternGlow.position.set(-1.9, 1.4, -3.2);
  scene.add(lanternGlow);

  scene.add(new THREE.HemisphereLight('#78c6b8', '#061816', 0.65));

  const metalMaps = createBrushedMetalMaps(512);
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#F2CA78',
    metalness: 0.94,
    roughness: 0.18,
    roughnessMap: metalMaps.roughnessMap,
    normalMap: metalMaps.normalMap,
    normalScale: new THREE.Vector2(0.3, 0.3),
    emissive: '#8A5A12',
    emissiveIntensity: 0.28,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#9C7A44',
    metalness: 0.86,
    roughness: 0.3,
    normalMap: metalMaps.normalMap,
  });
  // Carved aged dark celadon-jade architectural stone wall (beveled moon-arch edges catch warm moonlight!)
  const stoneWallMat = new THREE.MeshStandardMaterial({
    color: '#1C3F3C',
    metalness: 0.16,
    roughness: 0.38,
    normalMap: metalMaps.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
  });
  // Deep glazed ink-slate flying eaves roof tiles
  const eaveTileMat = new THREE.MeshStandardMaterial({
    color: '#0D2224',
    metalness: 0.45,
    roughness: 0.24,
    normalMap: metalMaps.normalMap,
  });

  // Reflective dark ink-water courtyard floor with raindrop ripple shader
  const waterGeo = new THREE.PlaneGeometry(36, 36);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = -1.65;
  scene.add(waterMesh);

  // 6 Sculpted Beveled Chinese Moon-Gate Pavilions receding along the misty water courtyard
  const gateAxis = new THREE.Group();
  gateAxis.position.set(-1.75, -1.65, 0.5);
  scene.add(gateAxis);

  const gates: Array<{ group: THREE.Group; targetY: number }> = [];
  const lintelPlaques: Array<{ dispose: () => void }> = [];

  FACTS.humanities.pillars.forEach((pillarName, i) => {
    const w = 3.85 - i * 0.22;
    const h = 3.55 - i * 0.16;
    const archR = 1.28 - i * 0.07;
    const z = -i * 1.95;

    const pavilion = createMoonGatePavilion(w, h, archR, stoneWallMat, eaveTileMat, goldMat);

    // Carved 3D gilded calligraphy lintel plaque mounted cleanly under the flying eaves!
    const plaque = createSpatialSculptedPlaque(
      {
        text: pillarName,
        size: 58,
        font: 'F3',
        sculpt: 'bevel_gold',
        color: '#FFF4D2',
      },
      0.38,
    );
    plaque.group.position.set(0, h - 0.18, 0.22);
    pavilion.add(plaque.group);
    lintelPlaques.push(plaque);

    pavilion.position.set(0, -4.6, z);
    gateAxis.add(pavilion);
    gates.push({ group: pavilion, targetY: 0 });
  });

  // Sculpted Museum-Grade Bronze & 24K Gold Armillary Sphere (浑天仪) framed through the Moon-Gates!
  const armillary = createBronzeArmillarySphere(goldMat, bronzeMat);
  armillary.group.position.set(-1.75, 0.25, -4.8);
  armillary.group.scale.setScalar(0.82);
  scene.add(armillary.group);

  // 28 Floating Warm Golden Silk Lanterns / Academician Star-Lanterns drifting softly through the mist
  const lanternCount = 28;
  const lanternGeo = new THREE.OctahedronGeometry(0.075, 1);
  const lanternMat = new THREE.MeshBasicMaterial({ color: '#FDE68A' });
  const lanterns = new THREE.InstancedMesh(lanternGeo, lanternMat, lanternCount);
  scene.add(lanterns);
  const dummy = new THREE.Object3D();

  return {
    id: 'S05',
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      skyMat.uniforms.uTime.value = t;
      waterMat.uniforms.uTime.value = t;
      camera.aspect = width / Math.max(1, height);

      // Pull camera back & angle gracefully to showcase ALL 6 beveled Moon-Gates, flying eaves, mirror water & bronze Armillary Sphere!
      const glide = clamp(t / 10, 0, 1);
      camera.position.set(
        1.95 - glide * 0.45 + Math.sin(t * 0.24) * 0.18,
        1.15 + glide * 0.15,
        9.4 - glide * 1.6,
      );
      camera.lookAt(-1.15, 0.45, -3.4);
      camera.updateProjectionMatrix();

      // 6 Beveled Moon-Gates emerge serenely from the misty ink-water
      gates.forEach((gt, idx) => {
        const rise = evalSpringStep(Math.max(0, t - idx * 0.36), 'monolith');
        gt.group.position.y = THREE.MathUtils.lerp(-4.4, gt.targetY, rise);
      });

      // Armillary Sphere (浑天仪) rises smoothly inside the moon-arch vanishing point
      const armProg = evalSpringStep(Math.max(0, t - 2.6), 'monolith');
      armillary.group.position.y = THREE.MathUtils.lerp(-2.5, 0.25, armProg);
      armillary.outerRing.rotation.y = t * 0.32;
      armillary.midRing.rotation.z = -t * 0.44;
      armillary.innerRing.rotation.x = t * 0.55;

      // Floating warm golden star-lanterns orbiting the sanctuary & rising from mirror water
      for (let i = 0; i < lanternCount; i++) {
        const ang = (i / lanternCount) * Math.PI * 2 + t * (0.18 + (i % 3) * 0.05);
        const rad = 1.65 + (i % 5) * 0.65;
        const lx = -1.75 + Math.cos(ang) * rad;
        const ly = -0.9 + ((i * 0.37 + t * 0.22) % 4.6);
        const lz = -3.8 + Math.sin(ang) * rad * 1.45;
        dummy.position.set(lx, ly, lz);
        const pulse = 0.72 + 0.38 * Math.sin(t * 3.4 + i * 1.3);
        dummy.scale.set(pulse, pulse * 1.35, pulse);
        dummy.updateMatrix();
        lanterns.setMatrixAt(i, dummy.matrix);
      }
      lanterns.instanceMatrix.needsUpdate = true;

      g.renderer.render(scene, camera);

      if (t > 0.2) sfx.cueOnce('S05_a1', 'wood_click', 0, 0.8);
      if (t > 1.5) sfx.cueOnce('S05_a2', 'wood_click', 1, 0.8);
      if (t > 2.8) sfx.cueOnce('S05_dome', 'glass_chime_noise', 2, 0.85);
      if (t > 4.6) sfx.cueOnce('S05_acad', 'pneumatic_thud', 0, 0.75);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      // Top-left poetic seal over Moon-Gate Sanctuary (zero stiff box!)
      const domeVis = smoothstep(2.4, 3.3, t);
      if (domeVis > 0.01) {
        overlay.drawBlock(
          {
            id: 'S05_plus1',
            text: `“6+1”东方人文商学 · ${FACTS.humanities.plusOne}`,
            x: 110,
            y: 96,
            size: 40,
            font: 'F3',
            align: 'left',
            sculpt: 'bevel_gold',
            alpha: domeVis,
            blur: (1 - domeVis) * 8,
          },
          t,
        );
      }

      // Right-hand airy poetic editorial typography floating over moonlit mist (ZERO clunky boxes!)
      const c1 = smoothstep(3.8, 4.6, t);
      if (c1 > 0.01) {
        overlay.drawBlock(
          {
            id: 'S05_prog',
            text: FACTS.humanities.program2026,
            x: 1385,
            y: 255,
            size: 52,
            font: 'F1',
            sculpt: 'bevel_gold',
            emblem: 'dna',
            emblemColor: '#F5CE74',
            alpha: c1,
            blur: (1 - c1) * 10,
          },
          t,
        );
      }

      const c2 = smoothstep(4.6, 5.4, t);
      if (c2 > 0.01) {
        overlay.drawBlock(
          {
            id: 'S05_partner',
            text: FACTS.humanities.partnerFoundation,
            x: 1385,
            y: 350,
            size: 28,
            font: 'F3',
            color: '#D8EBE4',
            alpha: c2,
          },
          t,
        );
        overlay.drawBlock(
          {
            id: 'S05_nums',
            text: `${FACTS.humanities.academicians} 两院院士  ×  ${FACTS.humanities.clinicalExperts} 临床专家`,
            x: 1385,
            y: 465,
            size: 46,
            font: 'F5',
            sculpt: 'bevel_gold',
            alpha: c2,
            blur: (1 - c2) * 10,
          },
          t,
        );
      }

      const c3 = smoothstep(5.8, 6.6, t);
      if (c3 > 0.01) {
        overlay.drawBlock(
          {
            id: 'S05_conc',
            text: '左手顶尖临床科研源头\n右手穿越周期的东方商道定力',
            x: 1385,
            y: 675,
            size: 40,
            font: 'F3',
            color: '#FFFDF7',
            alpha: c3,
            blur: (1 - c3) * 10,
          },
          t,
        );
      }
    },
    dispose() {
      lintelPlaques.forEach((p) => p.dispose());
      metalMaps.dispose();
      disposeObject3D(scene);
    },
  };
}
