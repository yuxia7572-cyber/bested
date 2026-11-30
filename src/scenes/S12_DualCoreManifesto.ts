import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { createBrushedMetalMaps, createLabFloorMaps } from '../kits/pbrMaterials';
import {
  createBronzeArmillarySphere,
  createSculptedFeatheredWing,
  type FeatheredWingRig,
} from '../kits/sculpturalModels';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

const SANCTUARY_LIGHT_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.999, 1.0);
}
`;

const SANCTUARY_LIGHT_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime;
out vec4 fragColor;

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  vec3 topWarm = vec3(0.95, 0.93, 0.89);
  vec3 midPearl = vec3(0.98, 0.97, 0.94);
  vec3 botMist = vec3(0.86, 0.83, 0.78);

  vec3 col = mix(botMist, midPearl, smoothstep(0.05, 0.45, y));
  col = mix(col, topWarm, smoothstep(0.55, 1.0, y));

  float diag = vUv.x * 0.72 + vUv.y * 0.48;
  float shaft1 = exp(-pow((diag - 0.56 - sin(uTime * 0.25) * 0.04) * 7.5, 2.0));
  float shaft2 = exp(-pow((diag - 0.88 + cos(uTime * 0.22) * 0.03) * 9.0, 2.0));
  col += vec3(0.18, 0.14, 0.06) * (shaft1 * 0.65 + shaft2 * 0.45);

  float d = length((vUv - vec2(0.5, 0.52)) * vec2(1.6, 1.0));
  col += vec3(0.16, 0.12, 0.05) * exp(-d * 3.0);

  fragColor = vec4(col, 1.0);
}
`;

/**
 * S12: 双核战略宣言 · 解剖级羽毛双翼 (01:50 - 02:00)
 * - 3-segment anatomical wing skeleton (Shoulder -> Forearm -> Manus) + 88 curved feathers per side
 *   with procedural barb normal/alpha maps and backlit rim sheen!
 * - Architectural travertine gallery sanctuary (stepped beveled plinth + sunlit colonnade + real shadows + custom IBL).
 */
export function createS12DualCoreManifesto(gfx: GfxKernel): CinemaScene {
  const scene = new THREE.Scene();
  const galleryEnv = gfx.createGradientEnvMap(
    '#FFFDF6',
    '#E8DBC4',
    '#7E6A4E',
    new THREE.Vector3(0.42, 0.78, 0.46),
    '#FFF7E2',
    1.15,
  );
  scene.environment = galleryEnv;

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 90);
  camera.filmGauge = 36;
  camera.setFocalLength(35);

  const skyMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: SANCTUARY_LIGHT_VERT,
    fragmentShader: SANCTUARY_LIGHT_FRAG,
    uniforms: { uTime: { value: 0 } },
    depthTest: false,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  scene.add(new THREE.AmbientLight('#fffcf5', 0.95));
  const key = new THREE.DirectionalLight('#fff5db', 2.8);
  key.position.set(5, 11, 9);
  key.castShadow = true;
  const sSize = gfx.isSoftwareGl ? 512 : 1024;
  key.shadow.mapSize.set(sSize, sSize);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 36;
  key.shadow.camera.left = -9;
  key.shadow.camera.right = 9;
  key.shadow.camera.top = 7;
  key.shadow.camera.bottom = -7;
  key.shadow.bias = -0.0005;
  scene.add(key);

  const rimGold = new THREE.DirectionalLight('#fde68a', 1.5);
  rimGold.position.set(-7, 5, -6);
  scene.add(rimGold);
  const rimMint = new THREE.DirectionalLight('#6ee7b7', 1.3);
  rimMint.position.set(7, 5, -6);
  scene.add(rimMint);

  const maps = createBrushedMetalMaps(512);
  const stoneMaps = createLabFloorMaps(512, '#EDE6D8', '#CBBBA0');

  // Architectural Travertine Stone Gallery Floor + Stepped Octagonal Pedestal + Colonnade
  const floorMat = new THREE.MeshStandardMaterial({
    map: stoneMaps.map,
    normalMap: stoneMaps.normalMap,
    roughnessMap: stoneMaps.roughnessMap,
    roughness: 0.36,
    metalness: 0.08,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(48, 42), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.85;
  floor.receiveShadow = true;
  scene.add(floor);

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#EAB308',
    emissive: '#92400E',
    emissiveIntensity: 0.16,
    metalness: 0.92,
    roughness: 0.18,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
  });
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    metalness: 0.86,
    roughness: 0.2,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
  });
  const travertineMat = new THREE.MeshStandardMaterial({
    color: '#E5DEC9',
    roughness: 0.55,
    metalness: 0.05,
    normalMap: stoneMaps.normalMap,
  });

  // Stepped architectural plinth beneath the twin wings & armillary medallion
  const plinthA = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.7, 0.24, 8), travertineMat);
  plinthA.position.y = -2.73;
  plinthA.receiveShadow = true;
  const plinthRim = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.045, 12, 64), goldMat);
  plinthRim.rotation.x = Math.PI / 2;
  plinthRim.position.y = -2.6;
  scene.add(plinthA, plinthRim);

  // Subtle flanking travertine sanctuary colonnade pillars framing depth
  const colGeo = new THREE.CylinderGeometry(0.28, 0.34, 8.2, 20);
  [-7.2, -4.6, 4.6, 7.2].forEach((cx, idx) => {
    const col = new THREE.Mesh(colGeo, travertineMat);
    col.position.set(cx, 1.2, -4.8 - (idx % 2) * 2.4);
    col.castShadow = true;
    col.receiveShadow = true;
    scene.add(col);
  });

  // Left Anatomical Feathered Wing: Global Compliance (Ivory Cream + 24K Gold Coverts)
  const leftWingRig: FeatheredWingRig = createSculptedFeatheredWing(-1, {
    primaryColor: '#FFF8E8',
    covertColor: '#D8A238',
    tipGlowColor: '#FEF3C7',
    rimSheenColor: '#FDE68A',
    trimMat: goldMat,
  });
  leftWingRig.root.position.set(-0.62, 0.55, 0.1);
  leftWingRig.root.scale.setScalar(1.02);
  scene.add(leftWingRig.root);

  // Right Anatomical Feathered Wing: Enterprise AI (Silver-Blue Ice + Deep Emerald Coverts)
  const rightWingRig: FeatheredWingRig = createSculptedFeatheredWing(1, {
    primaryColor: '#E0F2FE',
    covertColor: '#047857',
    tipGlowColor: '#A7F3D0',
    rimSheenColor: '#34D399',
    trimMat: obsidianMat,
  });
  rightWingRig.root.position.set(0.62, 0.55, 0.1);
  rightWingRig.root.scale.setScalar(1.02);
  scene.add(rightWingRig.root);

  // Central Sculpted Celestial Armillary Core uniting both wings
  const centerCore = createBronzeArmillarySphere(goldMat, obsidianMat);
  centerCore.group.position.set(0, 0.35, 0.55);
  centerCore.group.scale.setScalar(0.86);
  scene.add(centerCore.group);

  // Floating sunlit golden motes
  const dustCount = 110;
  const dustGeo = new THREE.OctahedronGeometry(0.032, 0);
  const dustMat = new THREE.MeshBasicMaterial({ color: '#D97706', transparent: true, opacity: 0.52 });
  const dust = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
  scene.add(dust);
  const dummy = new THREE.Object3D();

  return {
    id: 'S12',
    getCameraRange: () => ({ near: 0.1, far: 90 }),
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      skyMat.uniforms.uTime.value = t;
      camera.aspect = width / Math.max(1, height);

      // Staggered 3-joint anatomical unfurling from folded posture -> full majestic span
      const unfurl = evalSpringStep(Math.max(0, t - 0.55), 'monolith');
      const spread = clamp(unfurl, 0, 1.06);
      leftWingRig.setPose(spread, t);
      rightWingRig.setPose(spread, t + 0.35);

      const coreScale = evalSpringStep(Math.max(0, t - 1.8), 'snappy');
      centerCore.group.scale.setScalar(Math.max(0.01, coreScale * 0.86));
      centerCore.outerRing.rotation.z = t * 0.55;
      centerCore.midRing.rotation.y = t * 0.85;
      centerCore.innerRing.rotation.x = -t * 0.65;

      for (let i = 0; i < dustCount; i++) {
        const x = ((i * 1.93) % 12) - 6;
        const y = -2.2 + ((i * 0.43 + t * 0.18) % 6.2);
        const z = -2.5 + ((i * 1.37) % 5.0);
        dummy.position.set(x + Math.sin(t + i) * 0.15, y, z);
        dummy.scale.setScalar(0.6 + 0.5 * Math.sin(t * 2.5 + i));
        dummy.updateMatrix();
        dust.setMatrixAt(i, dummy.matrix);
      }
      dust.instanceMatrix.needsUpdate = true;

      // Full-duration camera dolly gliding gracefully closer to showcase layered feather barbs
      const fly = smoothstep(0.0, profile.durationSec, t);
      camera.position.set(
        Math.sin(t * 0.32) * 0.85,
        0.55 - fly * 0.18,
        11.2 - fly * 2.4,
      );
      camera.lookAt(0, 0.25, 0);
      camera.updateProjectionMatrix();

      g.renderer.render(scene, camera);

      if (t > 0.6) sfx.cueOnce('S12_wing', 'whoosh', 0, 0.9);
      if (t > 1.6) sfx.cueOnce('S12_lock', 'pneumatic_thud', 1, 0.95);
      if (t > 2.2) sfx.cueOnce('S12_gyro', 'crystal_ping', 2, 0.9);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S12_top',
          text: '上海商帅 · 2026 双核战略宣言',
          x: 960,
          y: 94,
          size: 54,
          font: 'F1',
          sculpt: 'ink_press',
          color: '#111827',
          emblem: 'seal',
        },
        t,
      );

      const leftA = smoothstep(1.3, 1.9, t);
      if (leftA > 0.02) {
        overlay.drawBlock(
          {
            id: 'S12_left',
            text: '左翼 · 全球合规出海',
            x: 400,
            y: 675,
            size: 48,
            font: 'F2',
            sculpt: 'bevel_gold',
            emblem: 'globe',
            emblemColor: '#EAB308',
            alpha: leftA,
          },
          t,
        );
        overlay.drawBlock(
          {
            id: 'S12_left_sub',
            text: 'FDA / EU MDR / BD 授权 / 本地化生态',
            x: 400,
            y: 742,
            size: 26,
            font: 'F4',
            color: '#78350F',
            alpha: leftA,
          },
          t,
        );
      }

      const rightA = smoothstep(1.9, 2.5, t);
      if (rightA > 0.02) {
        overlay.drawBlock(
          {
            id: 'S12_right',
            text: '右翼 · 企业级 AI',
            x: 1520,
            y: 675,
            size: 48,
            font: 'F2',
            sculpt: 'bevel_cyan',
            emblem: 'spark',
            emblemColor: '#10B981',
            alpha: rightA,
          },
          t,
        );
        overlay.drawBlock(
          {
            id: 'S12_right_sub',
            text: '私有语义本体 / Agent 群脑 / 组织重构',
            x: 1520,
            y: 742,
            size: 26,
            font: 'F4',
            color: '#064E3B',
            alpha: rightA,
          },
          t,
        );
      }

      const bot = smoothstep(4.2, 4.9, t);
      if (bot > 0.02) {
        overlay.drawBlock(
          {
            id: 'S12_bot',
            text: '以全球化打破内卷天花板 · 以企业级 AI 重铸核心护城河',
            x: 960,
            y: 880,
            size: 38,
            font: 'F3',
            sculpt: 'ink_press',
            color: '#111827',
            badgeFill: 'rgba(250, 247, 240, 0.86)',
            badgeBorder: '#D49A34',
            alpha: bot,
          },
          t,
        );
      }
    },
    dispose() {
      leftWingRig.dispose();
      rightWingRig.dispose();
      maps.dispose();
      stoneMaps.dispose();
      galleryEnv.dispose();
      disposeObject3D(scene);
    },
  };
}
