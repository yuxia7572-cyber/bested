import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { createBrushedMetalMaps } from '../kits/pbrMaterials';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

const VAULT_MIST_VERT = /* glsl */ `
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
 * Bioluminescent Emerald Sanctuary Mist Backdrop (虚实相生的科幻翡翠秘境)
 */
const VAULT_MIST_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime;
out vec4 fragColor;

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  vec3 deepBg = vec3(0.012, 0.055, 0.062);
  vec3 midJade = vec3(0.025, 0.145, 0.135);
  vec3 col = mix(midJade, deepBg, smoothstep(0.15, 0.95, y));

  // Radiant mint-emerald vanishing-point singularity beckoning beyond the 4 iris gates
  float d = length((vUv - vec2(0.5, 0.5)) * vec2(1.77, 1.0));
  col += vec3(0.18, 0.92, 0.68) * (exp(-d * 3.4) * 0.45 + exp(-d * 10.0) * 0.38);

  fragColor = vec4(col, 1.0);
}
`;

/**
 * Sculpted Mechanical Watchmaker Iris Vault Gate (10 interlocking curved beveled scimitar petals!)
 * Spirals gracefully open like a precision Swiss lens iris when pierced by the mint light beam.
 */
function createMechanicalIrisGate(
  outerMat: THREE.Material,
  bladeMat: THREE.Material,
  haloMat: THREE.MeshBasicMaterial,
): { group: THREE.Group; petals: THREE.Group[]; setOpen: (amt: number) => void } {
  const group = new THREE.Group();

  // Outer sculpted beveled mechanical ring housing + radial gear lugs
  const housing = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.24, 18, 64), outerMat);
  group.add(housing);

  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(2.42, 0.065, 14, 64), haloMat);
  haloRing.position.z = 0.22;
  group.add(haloRing);

  // Curved scimitar aperture petal shape with chamfered ExtrudeGeometry bevels!
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, 0);
  petalShape.quadraticCurveTo(1.2, 0.35, 2.38, 0.08);
  petalShape.quadraticCurveTo(1.6, -0.78, 0.15, -0.92);
  petalShape.closePath();

  const petalGeo = new THREE.ExtrudeGeometry(petalShape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 16,
  });

  const petals: THREE.Group[] = [];
  const count = 10;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 2.38, Math.sin(a) * 2.38, (i % 2) * 0.04);
    pivot.rotation.z = a + Math.PI;
    const mesh = new THREE.Mesh(petalGeo, bladeMat);
    pivot.add(mesh);
    group.add(pivot);
    petals.push(pivot);
  }

  const setOpen = (amt: number) => {
    const o = clamp(amt, 0, 1.08);
    petals.forEach((p, i) => {
      const baseA = (i / count) * Math.PI * 2 + Math.PI;
      // Rotate each curved petal outward tangentially to open the circular iris!
      p.rotation.z = baseA - o * 1.18;
    });
  };

  return { group, petals, setOpen };
}

/**
 * S18: 上海商帅四步破冰解法 · 薄荷绿光束贯穿四道机械虹膜闸门 (02:50 - 03:00)
 * Artistic Reconstruction: 4 Sculpted 10-Blade Watchmaker Iris Vault Gates spiraling open
 * sequentially as a luminous emerald plasma beam + 180 swirling emerald spores surge through!
 */
export function createS18FourStepBreakthrough(gfx: GfxKernel): CinemaScene {
  const scene = new THREE.Scene();
  scene.environment = gfx.envMap;

  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 110);
  camera.filmGauge = 36;
  camera.setFocalLength(30);

  const skyMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VAULT_MIST_VERT,
    fragmentShader: VAULT_MIST_FRAG,
    uniforms: { uTime: { value: 0 } },
    depthTest: false,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  scene.add(new THREE.AmbientLight('#10b981', 0.85));
  const mintLight = new THREE.PointLight('#34d399', 32, 42);
  mintLight.position.set(0, 3.2, 6);
  scene.add(mintLight);
  const goldRim = new THREE.DirectionalLight('#fde68a', 1.8);
  goldRim.position.set(6, 8, 8);
  goldRim.castShadow = true;
  goldRim.shadow.mapSize.set(1024, 1024);
  scene.add(goldRim);

  const maps = createBrushedMetalMaps(512);

  // Deep dark obsidian mirror floor reflecting the glowing emerald iris portals
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 52),
    new THREE.MeshStandardMaterial({
      color: '#020B0A',
      metalness: 0.92,
      roughness: 0.12,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(0.14, 0.14),
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -2.75, -8);
  floor.receiveShadow = true;
  scene.add(floor);

  const outerRingMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    metalness: 0.88,
    roughness: 0.24,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
  });

  const gates: Array<{
    iris: ReturnType<typeof createMechanicalIrisGate>;
    haloMat: THREE.MeshBasicMaterial;
    bladeMat: THREE.MeshStandardMaterial;
  }> = [];

  for (let i = 0; i < 4; i++) {
    const z = 4.5 - i * 4.4;
    const bladeMat = new THREE.MeshStandardMaterial({
      color: '#4C1D28',
      emissive: '#9F1239',
      emissiveIntensity: 0.28,
      metalness: 0.82,
      roughness: 0.24,
      normalMap: maps.normalMap,
    });
    const haloMat = new THREE.MeshBasicMaterial({ color: '#F43F5E' });
    const iris = createMechanicalIrisGate(outerRingMat, bladeMat, haloMat);
    iris.group.position.set(0, 0.1, z);
    scene.add(iris.group);
    gates.push({ iris, haloMat, bladeMat });
  }

  // Central Volumetric Emerald-Mint Plasma Beam + Helical Energy Vortex Ribbon!
  const beamGeo = new THREE.CylinderGeometry(0.12, 0.12, 24, 20);
  beamGeo.rotateX(Math.PI / 2);
  const beam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({ color: '#A7F3D0', transparent: true, opacity: 0.95 }),
  );
  beam.position.set(0, 0.1, -2.0);
  scene.add(beam);

  const outerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 24, 20).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#10B981', transparent: true, opacity: 0.28 }),
  );
  outerBeam.position.set(0, 0.1, -2.0);
  scene.add(outerBeam);

  // 180 Swirling Emerald Bioluminescent Energy Spores spiraling around the penetrating beam
  const sporeCount = 180;
  const sporeGeo = new THREE.OctahedronGeometry(0.052, 0);
  const sporeMat = new THREE.MeshBasicMaterial({ color: '#6EE7B7' });
  const spores = new THREE.InstancedMesh(sporeGeo, sporeMat, sporeCount);
  scene.add(spores);
  const dummy = new THREE.Object3D();

  const cRed = new THREE.Color('#F43F5E');
  const cMint = new THREE.Color('#34D399');
  const cBladeRed = new THREE.Color('#4C1D28');
  const cBladeJade = new THREE.Color('#0D4A3E');
  const cEmissiveRed = new THREE.Color('#9F1239');
  const cEmissiveMint = new THREE.Color('#059669');

  return {
    id: 'S18',
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      skyMat.uniforms.uTime.value = t;
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();

      const beamP = smoothstep(0.45, 6.6, t);
      beam.scale.set(0.65, 0.65, Math.max(0.01, beamP));
      beam.position.z = 5.4 - beamP * 11.4;
      outerBeam.scale.set(0.55, 0.55, Math.max(0.01, beamP));
      outerBeam.position.z = beam.position.z;

      gates.forEach((gt, idx) => {
        const openAt = 0.95 + idx * 1.42;
        const sp = evalSpringStep(Math.max(0, t - openAt), 'snappy');
        const openAmt = clamp(sp, 0, 1.06);
        gt.iris.setOpen(openAmt);
        gt.iris.group.rotation.z = openAmt * 0.25;
        const cMix = clamp(openAmt, 0, 1);
        gt.haloMat.color.copy(cRed).lerp(cMint, cMix);
        gt.bladeMat.color.copy(cBladeRed).lerp(cBladeJade, cMix);
        gt.bladeMat.emissive.copy(cEmissiveRed).lerp(cEmissiveMint, cMix);
      });

      // Swirling emerald energy spores streaming through the opened watchmaker irises
      for (let i = 0; i < sporeCount; i++) {
        const z = 8.5 - ((i * 0.42 + t * 7.5) % 24);
        const a = i * 1.37 + t * 2.4 + z * 0.4;
        const r = 0.45 + (i % 7) * 0.24;
        dummy.position.set(Math.cos(a) * r, 0.1 + Math.sin(a) * r, z);
        dummy.scale.setScalar(0.5 + 0.55 * Math.sin(t * 4.2 + i));
        dummy.updateMatrix();
        spores.setMatrixAt(i, dummy.matrix);
      }
      spores.instanceMatrix.needsUpdate = true;

      // Camera flies majestically straight along the centered spiraling emerald iris axis!
      const fly = smoothstep(0.6, 9.4, t);
      camera.position.set(Math.sin(t * 0.35) * 0.25, 0.25, 11.2 - fly * 10.8);
      camera.lookAt(0, 0.1, camera.position.z - 14.0);

      g.renderer.render(scene, camera);

      if (t > 1.0) sfx.cueOnce('S18_g1', 'crystal_ping', 0, 0.9);
      if (t > 2.45) sfx.cueOnce('S18_g2', 'crystal_ping', 1, 0.92);
      if (t > 3.9) sfx.cueOnce('S18_g3', 'crystal_ping', 2, 0.95);
      if (t > 5.35) sfx.cueOnce('S18_g4', 'crystal_ping', 3, 1.0);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S18_hdr',
          text: '上海商帅 · 全球合规出海四步破冰解法',
          x: 960,
          y: 90,
          size: 52,
          font: 'F1',
          sculpt: 'bevel_cyan',
          emblem: 'key',
          emblemColor: '#6EE7B7',
        },
        t,
      );

      // 4 crisp open editorial callouts framed cleanly in left/right flanks (zero solid boxes!)
      const slots = [
        { x: 440, y: 295, at: 1.0 },
        { x: 1480, y: 445, at: 2.42 },
        { x: 440, y: 615, at: 3.85 },
        { x: 1480, y: 775, at: 5.28 },
      ];

      FACTS.compliance.fourSteps.forEach((st, idx) => {
        const s = slots[idx];
        const sp = evalSpringStep(Math.max(0, t - s.at), 'precision');
        if (sp > 0.02) {
          overlay.drawBlock(
            {
              id: `S18_st_${st.step}`,
              text: `0${st.step} · ${st.title}`,
              x: s.x,
              y: s.y,
              size: 38,
              font: 'F2',
              color: '#A7F3D0',
              badgeFill: 'rgba(3, 24, 20, 0.56)',
              badgeBorder: '#34D399',
              alpha: clamp(sp * 1.4, 0, 1),
              scaleX: 0.86 + sp * 0.14,
              scaleY: 0.86 + sp * 0.14,
            },
            t,
          );
          overlay.drawBlock(
            {
              id: `S18_sub_${st.step}`,
              text: st.sub,
              x: s.x,
              y: s.y + 62,
              size: 24,
              font: 'F4',
              color: '#ECFDF5',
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
