import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { createBrushedMetalMaps } from '../kits/pbrMaterials';
import { createSculptedFeatheredWing, type FeatheredWingRig } from '../kits/sculpturalModels';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

const COSMIC_VORTEX_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.999, 1.0);
}
`;

const COSMIC_VORTEX_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime;
out vec4 fragColor;

void main() {
  vec2 p = (vUv - 0.5) * vec2(1.77, 1.0);
  float r = length(p);
  float a = atan(p.y, p.x);

  vec3 space = vec3(0.015, 0.024, 0.055);
  float rays = pow(0.5 + 0.5 * sin(a * 12.0 - uTime * 2.2 + r * 4.0), 3.0);
  vec3 goldBloom = vec3(1.0, 0.82, 0.36) * exp(-r * 2.8) * (0.45 + 0.35 * rays);
  vec3 cyanRim   = vec3(0.16, 0.74, 0.95) * exp(-abs(r - 0.42) * 5.0) * 0.28;
  vec3 mintHalo  = vec3(0.18, 0.85, 0.62) * exp(-abs(r - 0.58) * 4.5) * 0.20;

  float supernova = smoothstep(5.4, 7.9, uTime);
  vec3 col = space + goldBloom + cyanRim + mintHalo + vec3(1.0, 0.96, 0.82) * exp(-r * 3.5) * supernova * 1.15;

  fragColor = vec4(col, 1.0);
}
`;

/** Create a precision beveled triangular optical dispersion crystal prism */
function createOpticalTriPrismGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const r = 1.08;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.55,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.775);
  return geo;
}

/**
 * S23: 三位一体高速棱镜总成 (03:42 - 03:50)
 * - 3 Anatomical Feathered Wings (88 curved feathers each) converging at 120° tri-radial symmetry
 * - True Beveled Optical Dispersion Crystal Tri-Prism core (replaces raw Octahedron)
 * - Fine luminous ribbon filaments spiraling inward (replaces Capsule stubs)
 */
export function createS23TrinityPrismAssembly(gfx: GfxKernel): CinemaScene {
  const scene = new THREE.Scene();
  const spaceEnv = gfx.createGradientEnvMap(
    '#0E2244',
    '#3B82F6',
    '#F59E0B',
    new THREE.Vector3(0.4, 0.6, 0.7),
    '#FFF3CE',
    1.5,
  );
  scene.environment = spaceEnv;

  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 120);
  camera.filmGauge = 36;
  camera.setFocalLength(35);

  const skyMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: COSMIC_VORTEX_VERT,
    fragmentShader: COSMIC_VORTEX_FRAG,
    uniforms: { uTime: { value: 0 } },
    depthTest: false,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  scene.add(new THREE.AmbientLight('#64748b', 0.9));
  const lGold = new THREE.PointLight('#facc15', 38, 34);
  lGold.position.set(5, 5, 6);
  const lCyan = new THREE.PointLight('#38bdf8', 32, 34);
  lCyan.position.set(-6, -3, 5);
  const lMint = new THREE.PointLight('#34d399', 30, 34);
  lMint.position.set(0, -5, 6);
  scene.add(lGold, lCyan, lMint);

  const maps = createBrushedMetalMaps(512);
  const assembly = new THREE.Group();
  scene.add(assembly);

  // Central Dispersive Crystal Tri-Prism + Inner Glowing Singularity
  const prismGeo = createOpticalTriPrismGeometry();
  const prismMat = new THREE.MeshPhysicalMaterial({
    color: '#F8FAFC',
    emissive: '#92400E',
    emissiveIntensity: 0.25,
    metalness: 0.08,
    roughness: 0.04,
    transmission: 0.85,
    thickness: 1.4,
    ior: 1.72,
    iridescence: 1.0,
    iridescenceIOR: 1.65,
    clearcoat: 1.0,
  });
  const prism = new THREE.Mesh(prismGeo, prismMat);
  const innerCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.36, 1),
    new THREE.MeshBasicMaterial({ color: '#FEF08A' }),
  );
  assembly.add(prism, innerCore);

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#FACC15',
    emissive: '#CA8A04',
    emissiveIntensity: 0.35,
    metalness: 0.94,
    roughness: 0.16,
    normalMap: maps.normalMap,
  });
  const platinumMat = new THREE.MeshStandardMaterial({
    color: '#F8FAFC',
    metalness: 0.96,
    roughness: 0.12,
  });

  // 3 Anatomical Feathered Wings at 120° Tri-Radial Symmetry
  const wingConfigs = [
    {
      primaryColor: '#FFF6D6',
      covertColor: '#EAB308',
      tipGlowColor: '#FFFFFF',
      rimSheenColor: '#FDE047',
      angle: 0,
    },
    {
      primaryColor: '#DBEAFE',
      covertColor: '#2563EB',
      tipGlowColor: '#BAE6FD',
      rimSheenColor: '#38BDF8',
      angle: (Math.PI * 2) / 3,
    },
    {
      primaryColor: '#D1FAE5',
      covertColor: '#059669',
      tipGlowColor: '#A7F3D0',
      rimSheenColor: '#34D399',
      angle: (Math.PI * 4) / 3,
    },
  ];

  const triWings: Array<{ holder: THREE.Group; rig: FeatheredWingRig; baseAngle: number }> = [];
  wingConfigs.forEach((cfg) => {
    const holder = new THREE.Group();
    const rig = createSculptedFeatheredWing(1, cfg);
    rig.root.scale.setScalar(0.76);
    rig.root.position.set(1.28, 0.3, 0);
    holder.add(rig.root);
    holder.rotation.z = cfg.angle;
    assembly.add(holder);
    triWings.push({ holder, rig, baseAngle: cfg.angle });
  });

  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.048, 16, 96), goldMat);
  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(2.42, 0.036, 16, 80), platinumMat);
  assembly.add(ringOuter, ringInner);

  // Fine additive spiral light-streak filaments (replaces coarse Capsule blocks!)
  const streakCount = 120;
  const streakGeo = new THREE.PlaneGeometry(0.035, 1.45);
  streakGeo.rotateX(Math.PI / 2);
  const streakMat = new THREE.MeshBasicMaterial({
    color: '#FFFFFF',
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const streakInst = new THREE.InstancedMesh(streakGeo, streakMat, streakCount);
  const cG = new THREE.Color('#FEF08A');
  const cC = new THREE.Color('#38BDF8');
  const cM = new THREE.Color('#6EE7B7');
  for (let i = 0; i < streakCount; i++) {
    streakInst.setColorAt(i, i % 3 === 0 ? cG : i % 3 === 1 ? cC : cM);
  }
  if (streakInst.instanceColor) streakInst.instanceColor.needsUpdate = true;
  assembly.add(streakInst);
  const dummy = new THREE.Object3D();

  return {
    id: 'S23',
    getCameraRange: () => ({ near: 0.1, far: 120 }),
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      skyMat.uniforms.uTime.value = t;
      camera.aspect = width / Math.max(1, height);

      const lock = smoothstep(0.4, 4.4, t);
      const spinUp = 1.0 + Math.pow(smoothstep(2.2, 7.8, t), 2.3) * 8.5;

      triWings.forEach(({ holder, rig, baseAngle }, idx) => {
        const at = 0.35 + idx * 0.82;
        const sp = evalSpringStep(Math.max(0, t - at), 'heavy');
        const spread = (1 - clamp(sp, 0, 1)) * 5.2;
        rig.root.position.set(1.28 + spread, 0.25, -spread * 0.55);
        rig.setPose(clamp(sp, 0.15, 1.06), t + idx);
        holder.rotation.z = baseAngle + t * 0.36 * spinUp * 0.42;
        holder.rotation.x = Math.sin(t * 0.9 + idx) * 0.14;
      });

      ringOuter.rotation.x = t * 0.55 * spinUp * 0.25;
      ringOuter.rotation.y = t * 0.42;
      ringInner.rotation.y = -t * 0.85 * spinUp * 0.25;
      ringInner.rotation.x = Math.PI * 0.35;

      prism.rotation.set(t * 0.7 * spinUp * 0.28, t * 1.15 * spinUp * 0.3, t * 0.35);
      prismMat.emissiveIntensity = 0.22 + smoothstep(5.4, 7.8, t) * 1.3;
      const sc = 0.78 + lock * 0.24 + smoothstep(6.5, 7.8, t) * 0.3;
      prism.scale.setScalar(sc);
      innerCore.scale.setScalar(sc * (0.9 + 0.15 * Math.sin(t * 9.0)));

      for (let i = 0; i < streakCount; i++) {
        const a = (i / streakCount) * Math.PI * 2 + t * (0.75 + spinUp * 0.16);
        const rad = 6.2 - ((t * 2.1 + (i % 14) * 0.42) % 5.4);
        dummy.position.set(Math.cos(a) * rad, Math.sin(a) * rad, ((i % 9) - 4) * 0.95);
        dummy.lookAt(0, 0, 0);
        dummy.scale.set(1, 1, 0.8 + spinUp * 0.24);
        dummy.updateMatrix();
        streakInst.setMatrixAt(i, dummy.matrix);
      }
      streakInst.instanceMatrix.needsUpdate = true;

      camera.position.set(0, 0.2, 13.4 - smoothstep(0.0, profile.durationSec, t) * 4.2);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();

      g.renderer.render(scene, camera);

      if (t > 0.4) sfx.cueOnce('S23_r1', 'slam_impact', 0, 0.95);
      if (t > 1.3) sfx.cueOnce('S23_r2', 'slam_impact', 1, 0.95);
      if (t > 2.2) sfx.cueOnce('S23_r3', 'slam_impact', 2, 1.0);
      if (t > 5.0) sfx.cueOnce('S23_spin', 'whoosh', 3, 1.0);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      const pillars = [
        { id: 'p1', text: '27 载四万校友深厚底盘', x: 390, y: 215, at: 0.45, sculpt: 'bevel_gold' as const },
        { id: 'p2', text: '全球合规出海实战航道', x: 1530, y: 215, at: 1.3, sculpt: 'bevel_cyan' as const },
        { id: 'p3', text: '企业级 AI OS 先进生产力', x: 960, y: 855, at: 2.15, sculpt: 'bevel_cyan' as const },
      ];

      pillars.forEach((p) => {
        const sp = evalSpringStep(Math.max(0, t - p.at), 'heavy');
        if (sp > 0.02) {
          overlay.drawBlock(
            {
              id: `S23_${p.id}`,
              text: p.text,
              x: p.x,
              y: p.y,
              size: 46,
              font: 'F2',
              sculpt: p.sculpt,
              alpha: clamp(sp * 1.4, 0, 1),
              scaleX: 0.82 + sp * 0.18,
              scaleY: 0.82 + sp * 0.18,
            },
            t,
          );
        }
      });

      const unity = evalSpringStep(Math.max(0, t - 4.3), 'snappy');
      if (unity > 0.02) {
        overlay.drawBlock(
          {
            id: 'S23_unity',
            text: '三位一体 · 智启全球大健康新纪元',
            x: 960,
            y: 540,
            size: 64,
            font: 'F1',
            sculpt: 'bevel_gold',
            emblem: 'spark',
            emblemColor: '#FFFFFF',
            alpha: clamp(unity * 1.4, 0, 1),
            scaleX: 0.85 + unity * 0.15,
            scaleY: 0.85 + unity * 0.15,
          },
          t,
        );
      }
    },
    dispose() {
      triWings.forEach((w) => w.rig.dispose());
      maps.dispose();
      spaceEnv.dispose();
      disposeObject3D(scene);
    },
  };
}
