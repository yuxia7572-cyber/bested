import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { createBrushedMetalMaps, createLabFloorMaps } from '../kits/pbrMaterials';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

const HIGH_KEY_SKY_VERT = /* glsl */ `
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
 * Luminous High-Key Pure-White Architectural Void (#F8FAFC)
 * Matches timeline.ts AgX profile ("高调纯白空间 · 94 块坠渊与 6 块 24K 纯金孤碑").
 */
const HIGH_KEY_SKY_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime;
out vec4 fragColor;

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  // Crisp gallery pure-white zenith -> cool porcelain horizon -> soft warm sun halo
  vec3 topCol = vec3(0.955, 0.970, 0.990);
  vec3 midCol = vec3(0.975, 0.982, 0.992);
  vec3 botCol = vec3(0.910, 0.930, 0.960);

  vec3 col = mix(botCol, midCol, smoothstep(0.05, 0.45, y));
  col = mix(col, topCol, smoothstep(0.45, 1.0, y));

  // Subtle warm-champagne gallery skylight bloom behind the 6 surviving 24K gold monoliths
  float d = length((vUv - vec2(0.50, 0.48)) * vec2(1.5, 1.0));
  col += vec3(0.06, 0.045, 0.015) * exp(-d * 2.6);

  fragColor = vec4(col, 1.0);
}
`;

const WHITE_MIST_VERT = /* glsl */ `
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

const WHITE_MIST_FRAG = /* glsl */ `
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
  vec2 p = vUv * 6.5;
  float n = vnoise(p + vec2(uTime * 0.14, -uTime * 0.1)) * 0.65
          + vnoise(p * 2.2 - vec2(uTime * 0.2, uTime * 0.12)) * 0.35;
  vec3 mist = mix(vec3(0.88, 0.91, 0.95), vec3(0.99, 0.99, 1.0), n);
  float edge = smoothstep(0.5, 0.12, length(vUv - 0.5));
  fragColor = vec4(mist, edge * (0.65 + n * 0.25));
}
`;

/**
 * S19: 戳破 AI 泡沫：仅 6% 盈利 (03:00 - 03:10)
 * High-Key Pure-White Architectural Space (#F8FAFC, AgX, real shadows & custom bright IBL):
 * 100 sculpted faceted hexagonal crystal monoliths arranged in a golden-angle phyllotaxis deck —
 * 94 frosted porcelain/slate monoliths fracture and plunge into the silver-white cloud abyss,
 * leaving ONLY 6 radiant 24K solid-gold crystal monoliths standing tall on stepped bronze pedestals!
 */
export function createS19AiBubbleSixPercent(gfx: GfxKernel): CinemaScene {
  const highKeyEnv = gfx.createGradientEnvMap(
    '#FFFFFF',
    '#B8C4D4',
    '#3B4657',
    new THREE.Vector3(0.45, 0.78, 0.42),
    '#FFE49E',
    1.55,
  );

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F8FAFC');
  scene.environment = highKeyEnv;

  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 130);
  camera.filmGauge = 36;
  camera.setFocalLength(38);

  const skyMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: HIGH_KEY_SKY_VERT,
    fragmentShader: HIGH_KEY_SKY_FRAG,
    uniforms: { uTime: { value: 0 } },
    depthTest: false,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  scene.add(new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.15));
  const key = new THREE.DirectionalLight('#fff7e2', 2.75);
  key.position.set(9, 18, 11);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 48;
  key.shadow.camera.left = -12;
  key.shadow.camera.right = 12;
  key.shadow.camera.top = 12;
  key.shadow.camera.bottom = -12;
  key.shadow.bias = -0.0004;
  scene.add(key);

  const rimCool = new THREE.DirectionalLight('#bae6fd', 1.05);
  rimCool.position.set(-10, 8, -8);
  scene.add(rimCool);

  const maps = createBrushedMetalMaps(512);
  const deckMaps = createLabFloorMaps(512, '#F4F7FB', '#CBD5E1');
  deckMaps.map.repeat.set(8, 8);
  deckMaps.normalMap.repeat.set(8, 8);
  deckMaps.roughnessMap.repeat.set(8, 8);

  // Architectural gallery apron deck receiving crisp soft shadows from the 6 golden monoliths
  const deckRing = new THREE.Mesh(
    new THREE.RingGeometry(6.8, 22, 64),
    new THREE.MeshStandardMaterial({
      map: deckMaps.map,
      normalMap: deckMaps.normalMap,
      roughnessMap: deckMaps.roughnessMap,
      roughness: 0.42,
      metalness: 0.08,
    }),
  );
  deckRing.rotation.x = -Math.PI / 2;
  deckRing.position.y = -2.36;
  deckRing.receiveShadow = true;
  scene.add(deckRing);

  // Luminous white cloud-abyss plane below the central chasm
  const mistMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: WHITE_MIST_VERT,
    fragmentShader: WHITE_MIST_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
  });
  const mistPlane = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), mistMat);
  mistPlane.rotation.x = -Math.PI / 2;
  mistPlane.position.y = -2.55;
  scene.add(mistPlane);

  // Sculpted Faceted Hexagonal Crystal Monolith (LatheGeometry with tapered apex)
  const crystalProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.30, 0.14),
    new THREE.Vector2(0.36, 2.05),
    new THREE.Vector2(0.24, 2.62),
    new THREE.Vector2(0.005, 3.12),
  ];
  const crystalGeo = new THREE.LatheGeometry(crystalProfile, 6);

  const frostedSlateMat = new THREE.MeshStandardMaterial({
    color: '#CBD5E1',
    metalness: 0.22,
    roughness: 0.44,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    flatShading: true,
  });

  const goldCrystalMat = new THREE.MeshStandardMaterial({
    color: '#D49218',
    emissive: '#7C4106',
    emissiveIntensity: 0.28,
    metalness: 0.96,
    roughness: 0.15,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    flatShading: true,
  });

  const pedestalMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.78,
    roughness: 0.26,
    normalMap: maps.normalMap,
  });

  const beamMat = new THREE.MeshBasicMaterial({
    color: '#F59E0B',
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const crownRingMat = new THREE.MeshStandardMaterial({
    color: '#D97706',
    emissive: '#F59E0B',
    emissiveIntensity: 0.5,
    metalness: 0.92,
    roughness: 0.18,
  });

  // Exactly 6 winner indices out of 100 (FACTS.aiProductivity.ebitWinnerRate = '6%')
  const winnerSet = new Set([6, 14, 23, 31, 42, 54]);
  const frostedInst = new THREE.InstancedMesh(crystalGeo, frostedSlateMat, 94);
  frostedInst.castShadow = true;
  frostedInst.receiveShadow = true;
  scene.add(frostedInst);

  const frostedMeta: Array<{ x: number; z: number; baseH: number; delay: number; rotAxis: number }> = [];
  const goldSpires: Array<{ group: THREE.Group; ring: THREE.Mesh; x: number; z: number }> = [];

  const pedGeo = new THREE.CylinderGeometry(0.46, 0.56, 0.24, 6);
  const beamGeo = new THREE.CylinderGeometry(0.16, 0.48, 10.5, 18, 1, true);
  const ringGeo = new THREE.TorusGeometry(0.62, 0.026, 12, 48);

  const goldenAngle = 2.39996323;
  for (let i = 0; i < 100; i++) {
    const r = Math.sqrt(i + 0.6) * 0.68;
    const theta = i * goldenAngle;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;

    if (winnerSet.has(i)) {
      const g = new THREE.Group();
      const ped = new THREE.Mesh(pedGeo, pedestalMat);
      ped.position.y = 0.12;
      ped.castShadow = true;
      ped.receiveShadow = true;
      g.add(ped);

      const mesh = new THREE.Mesh(crystalGeo, goldCrystalMat);
      mesh.position.y = 0.22;
      mesh.scale.set(1.2, 1.38, 1.2);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);

      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 6.2;
      g.add(beam);

      const ring = new THREE.Mesh(ringGeo, crownRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 4.55;
      g.add(ring);

      g.position.set(x, -2.35, z);
      scene.add(g);
      goldSpires.push({ group: g, ring, x, z });
    } else {
      frostedMeta.push({
        x,
        z,
        baseH: 0.72 + ((i * 19) % 10) * 0.065,
        delay: 1.7 + r * 0.16 + ((i * 13) % 8) * 0.06,
        rotAxis: ((i * 23) % 10) * 0.12 - 0.6,
      });
    }
  }

  // Subtle floating golden dust motes in the high-key gallery air
  const dustCount = gfx.isSoftwareGl ? 60 : 120;
  const dustMesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.036, 0),
    new THREE.MeshBasicMaterial({ color: '#D97706', transparent: true, opacity: 0.55 }),
    dustCount,
  );
  scene.add(dustMesh);

  const dummy = new THREE.Object3D();

  return {
    id: 'S19',
    getCameraRange: () => ({ near: 0.1, far: 130 }),
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      skyMat.uniforms.uTime.value = t;
      mistMat.uniforms.uTime.value = t;
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();

      // 94 frosted porcelain/slate monoliths plunge cleanly into the white abyss below
      for (let i = 0; i < frostedMeta.length; i++) {
        const m = frostedMeta[i];
        const fallT = Math.max(0, t - m.delay);
        const dropY = 0.5 * 14.0 * fallT * fallT;
        const y = -2.35 - dropY;
        dummy.position.set(m.x, y, m.z);
        dummy.rotation.set(fallT * m.rotAxis * 1.2, i * 0.5, fallT * m.rotAxis);
        const sc = y < -14 ? 0.001 : 1;
        dummy.scale.set(sc, sc * m.baseH, sc);
        dummy.updateMatrix();
        frostedInst.setMatrixAt(i, dummy.matrix);
      }
      frostedInst.instanceMatrix.needsUpdate = true;

      // 6 solid-gold monoliths elevate majestically and ignite golden light shafts
      const goldLift = evalSpringStep(Math.max(0, t - 3.2), 'monolith');
      beamMat.opacity = smoothstep(3.1, 4.4, t) * 0.16;

      goldSpires.forEach((gs, idx) => {
        const boost = 0.88 + clamp(goldLift, 0, 1.05) * 0.26;
        gs.group.scale.set(1, boost, 1);
        gs.group.position.y = -2.7 + Math.sin(t * 1.8 + idx * 1.1) * 0.06;
        gs.ring.rotation.z = t * 0.9 + idx;
        gs.ring.position.y = 4.45 + Math.sin(t * 2.2 + idx) * 0.12;
      });

      for (let i = 0; i < dustCount; i++) {
        const ang = i * 1.6 + t * 0.18;
        const rad = 2.0 + (i % 9) * 0.72;
        dummy.position.set(Math.cos(ang) * rad, -1.2 + ((i * 0.37 + t * 0.32) % 6.8), Math.sin(ang) * rad);
        dummy.rotation.set(t * 0.5, i, 0);
        dummy.scale.setScalar(0.6 + 0.4 * Math.sin(t * 3 + i));
        dummy.updateMatrix();
        dustMesh.setMatrixAt(i, dummy.matrix);
      }
      dustMesh.instanceMatrix.needsUpdate = true;

      const orbit = smoothstep(0.0, profile.durationSec, t);
      const ang = 0.38 + orbit * 0.62;
      const dist = 17.8 - orbit * 2.6;
      camera.position.set(Math.sin(ang) * dist, 7.6 - orbit * 1.4, Math.cos(ang) * dist);
      camera.lookAt(0, 0.35, 0);

      g.renderer.render(scene, camera);

      if (t > 1.85) sfx.cueOnce('S19_drop1', 'slam_impact', 0, 0.95);
      if (t > 2.7) sfx.cueOnce('S19_drop2', 'pneumatic_thud', 1, 0.9);
      if (t > 3.45) sfx.cueOnce('S19_gold', 'crystal_ping', 2, 1.0);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      // High-contrast ink-charcoal typography engineered for pure-white gallery space!
      overlay.drawBlock(
        {
          id: 'S19_hdr',
          text: '戳破 AI 概念泡沫 · 为什么多数企业只停留在演示层？',
          x: 960,
          y: 88,
          size: 48,
          font: 'F1',
          sculpt: 'ink_press',
          color: '#0F172A',
        },
        t,
      );

      const m1 = smoothstep(0.55, 1.15, t);
      if (m1 > 0.02) {
        overlay.drawBlock(
          {
            id: 'S19_88',
            text: `${FACTS.aiProductivity.orgAdoptionRate} 企业已尝试部署 AI  ·  ${FACTS.aiProductivity.isolatedAgentFailRate} 孤岛 Agent 失败`,
            x: 960,
            y: 178,
            size: 31,
            font: 'F5',
            color: '#1E293B',
            badgeFill: 'rgba(255, 255, 255, 0.90)',
            badgeBorder: '#CBD5E1',
            alpha: m1,
          },
          t,
        );
      }

      // Climax 6% Pure-Gold Sculpted Reveal anchored on high-contrast obsidian-gold plate
      const sp = evalSpringStep(Math.max(0, t - 3.5), 'heavy');
      if (sp > 0.02) {
        overlay.drawBlock(
          {
            id: 'S19_6pct',
            text: `仅 ${FACTS.aiProductivity.ebitWinnerRate} 企业实现 ${FACTS.aiProductivity.ebitThreshold} 真实 EBIT 盈利`,
            x: 960,
            y: 885,
            size: 60,
            font: 'F2',
            sculpt: 'bevel_gold',
            emblem: 'target',
            emblemColor: '#FEF08A',
            badgeFill: 'rgba(15, 23, 42, 0.92)',
            badgeBorder: '#D97706',
            alpha: clamp(sp * 1.4, 0, 1),
            scaleX: 0.84 + sp * 0.16,
            scaleY: 0.84 + sp * 0.16,
          },
          t,
        );
      }
    },
    dispose() {
      maps.dispose();
      deckMaps.dispose();
      highKeyEnv.dispose();
      disposeObject3D(scene);
    },
  };
}
