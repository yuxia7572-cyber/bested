import * as THREE from 'three';
import { clamp, evaluateChunkToSlot, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { createSpatialSculptedPlaque } from '../core/type';
import { FACTS, PROVINCIAL_CHAPTERS } from '../data/facts';
import { createBrushedMetalMaps } from '../kits/pbrMaterials';
import { createBiotechHelixCore } from '../kits/sculpturalModels';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

const SANCTUARY_SKY_VERT = /* glsl */ `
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
 * Luminous Sunlit Alabaster-Pearl & Warm Champagne Atmospheric Sanctuary Backdrop
 * Replaces flat grey motherboard with museum-grade warm sunlit gallery atmosphere.
 */
const SANCTUARY_SKY_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime;
out vec4 fragColor;

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  vec3 topCol  = vec3(0.11, 0.16, 0.24);
  vec3 midCol  = vec3(0.22, 0.30, 0.40);
  vec3 warmHor = vec3(0.86, 0.76, 0.62);
  vec3 col = mix(warmHor, midCol, smoothstep(0.05, 0.56, y));
  col = mix(col, topCol, smoothstep(0.45, 1.0, y));

  // Soft sunlit amber bloom hovering behind the biotech sculpture sanctuary
  vec2 sun = vec2(0.50, 0.48);
  float d = length((vUv - sun) * vec2(1.55, 1.0));
  col += vec3(0.55, 0.42, 0.22) * exp(-d * 2.6);

  // Subtle horizontal silky golden mist ribbons
  float mist = sin(vUv.y * 18.0 + uTime * 0.45) * 0.5 + 0.5;
  col += vec3(0.16, 0.13, 0.08) * mist * smoothstep(0.55, 0.12, y) * 0.35;

  fragColor = vec4(col, 1.0);
}
`;

/**
 * S04: 全产业链同窗闭环 (00:30 - 00:40)
 * Complete 3D Artistic Reconstruction:
 * Sunlit Molten-Gold & Crystal Kinetic Biotech Sanctuary — 4 sculpted 3D industry stations
 * linked by a luminous flowing golden energy river + 24 arched provincial light-bridges radiating from Shanghai.
 */
export function createS04IndustryChain(gfx: GfxKernel): CinemaScene {
  const scene = new THREE.Scene();
  scene.environment = gfx.envMap;

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 120);
  camera.filmGauge = 36;
  camera.setFocalLength(36);

  // Warm backlit sanctuary sky dome
  const skyMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: SANCTUARY_SKY_VERT,
    fragmentShader: SANCTUARY_SKY_FRAG,
    uniforms: { uTime: { value: 0 } },
    depthTest: false,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  // Studio-grade 3-point sculptural lighting
  const key = new THREE.DirectionalLight('#fff2d6', 3.0);
  key.position.set(6, 11, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0005;
  scene.add(key);
  const rimCyan = new THREE.DirectionalLight('#67e8f9', 1.45);
  rimCyan.position.set(-8, 6, -7);
  scene.add(rimCyan);
  const warmFill = new THREE.PointLight('#f59e0b', 16, 22);
  warmFill.position.set(0, 2.2, 0);
  scene.add(warmFill);
  scene.add(new THREE.HemisphereLight('#e0f2fe', '#1e293b', 0.95));

  const maps = createBrushedMetalMaps(512);

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#F2CA78',
    metalness: 0.95,
    roughness: 0.18,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    emissive: '#8A5610',
    emissiveIntensity: 0.25,
  });
  const pearlSteelMat = new THREE.MeshStandardMaterial({
    color: '#E2E8F0',
    metalness: 0.82,
    roughness: 0.24,
    normalMap: maps.normalMap,
  });
  const jadeGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#2DD4BF',
    emissive: '#0D9488',
    emissiveIntensity: 0.42,
    metalness: 0.12,
    roughness: 0.1,
    transmission: 0.62,
    thickness: 0.9,
  });
  const cobaltCrystalMat = new THREE.MeshPhysicalMaterial({
    color: '#38BDF8',
    emissive: '#0284C7',
    emissiveIntensity: 0.48,
    metalness: 0.18,
    roughness: 0.12,
    transmission: 0.52,
    thickness: 0.8,
  });

  // Reflective dark-slate mirror water sanctuary floor
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(28, 64),
    new THREE.MeshStandardMaterial({
      color: '#101A28',
      metalness: 0.72,
      roughness: 0.16,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(0.15, 0.15),
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.65;
  floor.receiveShadow = true;
  scene.add(floor);

  const world = new THREE.Group();
  world.position.set(0, -0.1, 0);
  scene.add(world);

  // Sweeping Closed-Loop Molten-Gold Elliptical River connecting all 4 Biotech Stations
  const loopPts: THREE.Vector3[] = [];
  const loopSegs = 64;
  for (let i = 0; i < loopSegs; i++) {
    const a = (i / loopSegs) * Math.PI * 2;
    loopPts.push(
      new THREE.Vector3(
        Math.cos(a) * 4.5,
        Math.sin(a * 2.0) * 0.38 - 0.55,
        Math.sin(a) * 2.75,
      ),
    );
  }
  const loopCurve = new THREE.CatmullRomCurve3(loopPts, true);
  const goldRiver = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 160, 0.085, 16, true), goldMat);
  const outerGlassRiver = new THREE.Mesh(
    new THREE.TubeGeometry(loopCurve, 160, 0.16, 12, true),
    new THREE.MeshPhysicalMaterial({
      color: '#FEF3C7',
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.1,
    }),
  );
  world.add(goldRiver, outerGlassRiver);

  // 28 Luminous Golden Value-Chain Energy Orbs flowing smoothly along the closed loop
  const orbGeo = new THREE.SphereGeometry(0.11, 14, 14);
  const orbMat = new THREE.MeshBasicMaterial({ color: '#FDE68A' });
  const flowOrbs = new THREE.InstancedMesh(orbGeo, orbMat, 28);
  world.add(flowOrbs);

  // Central Sculpted 24-Province Meridian Constellation Dome (Shanghai Hub radiating 24 golden light-arcs!)
  const hubGroup = new THREE.Group();
  hubGroup.position.set(0, -0.75, 0);
  const hubPedestal = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(1.45, 0.0),
        new THREE.Vector2(1.22, 0.24),
        new THREE.Vector2(0.95, 0.34),
        new THREE.Vector2(0.01, 0.36),
      ],
      36,
    ),
    pearlSteelMat,
  );
  hubPedestal.position.y = -0.88;
  hubGroup.add(hubPedestal);

  const shanghaiCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), goldMat);
  shanghaiCore.position.y = 0.08;
  hubGroup.add(shanghaiCore);

  // 24 Arched Golden Bridges radiating from Shanghai core to each Provincial Chapter node!
  const provinceNodes: THREE.Mesh[] = [];
  const nodeGeo = new THREE.SphereGeometry(0.068, 12, 12);
  PROVINCIAL_CHAPTERS.forEach((prov, idx) => {
    const angle = (idx / PROVINCIAL_CHAPTERS.length) * Math.PI * 2;
    const rad = idx === 0 ? 0.01 : 1.35 + (idx % 3) * 0.42;
    const tx = Math.cos(angle) * rad;
    const tz = Math.sin(angle) * rad * 0.82;

    if (idx > 0) {
      const arcCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0.12, 0),
        new THREE.Vector3(tx * 0.5, 0.72 + (idx % 4) * 0.18, tz * 0.5),
        new THREE.Vector3(tx, -0.45, tz),
      );
      const arcMesh = new THREE.Mesh(
        new THREE.TubeGeometry(arcCurve, 22, 0.014, 6, false),
        new THREE.MeshBasicMaterial({
          color: idx % 2 === 0 ? '#F5CE74' : '#38BDF8',
          transparent: true,
          opacity: 0.65,
        }),
      );
      hubGroup.add(arcMesh);
    }

    const pNode = new THREE.Mesh(
      nodeGeo,
      new THREE.MeshStandardMaterial({
        color: idx === 0 ? '#F59E0B' : '#E5C588',
        emissive: idx === 0 ? '#F97316' : '#D97706',
        emissiveIntensity: idx === 0 ? 1.8 : 0.9,
        metalness: 0.6,
        roughness: 0.2,
      }),
    );
    pNode.position.set(tx, idx === 0 ? 0.12 : -0.45, tz);
    hubGroup.add(pNode);
    provinceNodes.push(pNode);
  });
  world.add(hubGroup);

  // 4 Bespoke Sculpted 3D Biotech Value-Chain Stations mounted on the Molten-Gold Loop
  const stationPositions = [
    new THREE.Vector3(-4.5, 0.2, 0.0),  // 01 研发 CRO
    new THREE.Vector3(0.0, 0.2, -2.75), // 02 药械智造
    new THREE.Vector3(4.5, 0.2, 0.0),   // 03 商业流通
    new THREE.Vector3(0.0, 0.2, 2.75),  // 04 临床与资本
  ];
  const stationLabels = [
    '01 研发 CRO',
    '02 药械智造',
    '03 商业流通',
    '04 临床与资本',
  ];

  const stations: THREE.Group[] = [];
  const stationPlaques: Array<{ dispose: () => void }> = [];

  // Station 1: Sculpted 3D DNA Double-Helix
  const st1 = new THREE.Group();
  const dna = createBiotechHelixCore(goldMat, jadeGlassMat, pearlSteelMat, 2.0, 0.42);
  dna.position.y = 0.6;
  st1.add(dna);

  // Station 2: Precision LatheGeometry Glass Bioreactor & Beveled Turbine
  const st2 = new THREE.Group();
  const vessel = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.55, 0.06),
        new THREE.Vector2(0.62, 0.45),
        new THREE.Vector2(0.58, 1.25),
        new THREE.Vector2(0.42, 1.55),
        new THREE.Vector2(0.42, 1.72),
        new THREE.Vector2(0.01, 1.75),
      ],
      32,
    ),
    cobaltCrystalMat,
  );
  vessel.position.y = -0.2;
  const collar1 = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.045, 14, 48), goldMat);
  collar1.rotation.x = Math.PI / 2;
  collar1.position.y = 0.35;
  const collar2 = collar1.clone();
  collar2.position.y = 1.05;
  st2.add(vessel, collar1, collar2);

  // Station 3: Meridian Logistics Glass Sphere + Intersecting Golden Trade Orbits
  const st3 = new THREE.Group();
  const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 2), jadeGlassMat);
  globe.position.y = 0.65;
  const orbitA = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.032, 12, 56), goldMat);
  orbitA.position.y = 0.65;
  orbitA.rotation.x = 0.72;
  const orbitB = orbitA.clone();
  orbitB.rotation.y = 1.05;
  st3.add(globe, orbitA, orbitB);

  // Station 4: Interlocking Beveled 24K Gold Celestial Capital Rings & Jade Prism
  const st4 = new THREE.Group();
  const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), cobaltCrystalMat);
  prism.scale.set(0.85, 1.45, 0.85);
  prism.position.y = 0.65;
  const capRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.04, 14, 56), goldMat);
  capRing1.position.y = 0.65;
  const capRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.032, 14, 56), pearlSteelMat);
  capRing2.position.y = 0.65;
  capRing2.rotation.x = Math.PI * 0.48;
  st4.add(prism, capRing1, capRing2);

  const builtStations = [st1, st2, st3, st4];
  builtStations.forEach((st, idx) => {
    // Carved circular pedestal ring beneath every sculpture
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.92, 0.22, 32),
      pearlSteelMat,
    );
    base.position.y = -0.62;
    const baseRim = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.03, 12, 48), goldMat);
    baseRim.rotation.x = Math.PI / 2;
    baseRim.position.y = -0.5;
    st.add(base, baseRim);

    // Floating open gold 3D caption directly above each sculpture (zero stiff boxes!)
    const plaque = createSpatialSculptedPlaque(
      {
        text: stationLabels[idx],
        size: 56,
        font: 'F1',
        color: '#FFFDF7',
        sculpt: 'bevel_gold',
      },
      0.72,
      { doubleSide: true },
    );
    plaque.group.position.set(0, 2.02, 0);
    st.add(plaque.group);
    stationPlaques.push(plaque);

    st.position.copy(stationPositions[idx]);
    world.add(st);
    stations.push(st);
  });

  const dummy = new THREE.Object3D();

  return {
    id: 'S04',
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      skyMat.uniforms.uTime.value = t;
      camera.aspect = width / Math.max(1, height);

      // Sweeping cinema Steadicam arc orbiting the molten-gold value-chain sanctuary (all 4 stations framed!)
      const angle = -0.35 + clamp(t / 10, 0, 1) * 0.95;
      const dist = 13.0 - smoothstep(0, 8.5, t) * 1.25;
      camera.position.set(
        Math.sin(angle) * dist,
        4.35 + Math.sin(t * 0.35) * 0.24,
        Math.cos(angle) * dist,
      );
      camera.lookAt(0, 0.25, 0);
      camera.updateProjectionMatrix();

      // Animate sculptures gracefully
      dna.rotation.y = t * 0.72;
      collar1.rotation.z = t * 0.9;
      collar2.rotation.z = -t * 0.7;
      orbitA.rotation.z = t * 0.65;
      orbitB.rotation.x = -t * 0.58;
      prism.rotation.y = t * 0.85;
      capRing1.rotation.y = t * 0.52;
      capRing2.rotation.z = -t * 0.64;
      shanghaiCore.rotation.y = t * 0.9;
      shanghaiCore.rotation.x = Math.sin(t * 0.6) * 0.25;

      // Station plaques softly face camera for crisp readability from every orbit angle
      stations.forEach((st, idx) => {
        const appear = smoothstep(idx * 0.95 + 0.1, idx * 0.95 + 0.9, t);
        st.scale.setScalar(0.25 + appear * 0.75);
        st.position.y = stationPositions[idx].y + Math.sin(t * 1.4 + idx * 1.6) * 0.08;
        const plaqueChild = st.children[st.children.length - 1];
        if (plaqueChild) plaqueChild.lookAt(camera.position);
      });

      // Flowing golden orbs racing smoothly around the closed loop
      for (let i = 0; i < 28; i++) {
        const u = (i / 28 + t * 0.14) % 1;
        const p = loopCurve.getPointAt(u);
        dummy.position.copy(p);
        const pulse = 0.75 + 0.45 * Math.sin(t * 5.0 + i * 0.9);
        dummy.scale.setScalar(pulse);
        dummy.updateMatrix();
        flowOrbs.setMatrixAt(i, dummy.matrix);
      }
      flowOrbs.instanceMatrix.needsUpdate = true;

      // Provincial nodes light up in radial wave from Shanghai (4.2s - 8.5s)
      const litCount = clamp(Math.floor(Math.max(0, t - 3.6) * 6.5) + 1, 1, 24);
      provinceNodes.forEach((pn, idx) => {
        const s = idx < litCount ? 1.15 + Math.sin(t * 4 + idx) * 0.18 : 0.45;
        pn.scale.setScalar(s);
      });

      g.renderer.render(scene, camera);

      if (t > 0.4) sfx.cueOnce('S04_s1', 'slot_tick', 0, 0.8);
      if (t > 1.6) sfx.cueOnce('S04_s2', 'slot_tick', 1, 0.85);
      if (t > 2.8) sfx.cueOnce('S04_s3', 'slot_tick', 2, 0.85);
      if (t > 4.0) sfx.cueOnce('S04_s4', 'pneumatic_thud', 3, 0.9);
      if (t > 6.5) sfx.cueOnce('S04_flaps', 'glass_chime_noise', 1, 0.78);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      // Airy open cinema header top-left (zero boxes!)
      overlay.drawBlock(
        {
          id: 'S04_title',
          text: '全产业链同窗闭环',
          x: 110,
          y: 96,
          size: 56,
          font: 'F1',
          color: '#FFFDF7',
          align: 'left',
          sculpt: 'bevel_gold',
        },
        t,
      );

      // Right floating provincial chapter constellation count (no boxed border!)
      const litCount = clamp(Math.floor(Math.max(0, t - 3.6) * 6.5) + 1, 1, 24);
      overlay.drawBlock(
        {
          id: 'S04_prov_header',
          text: `沪枢纽辐射 · ${String(litCount).padStart(2, '0')} / ${FACTS.scale.provincialChapters} 省级校友会互联`,
          x: 1810,
          y: 96,
          size: 34,
          font: 'F5',
          color: '#F5CE74',
          align: 'right',
        },
        t,
      );

      // Poetic open hero lockup floating cleanly in lower third (safe margin y = 860)
      const conc = evaluateChunkToSlot(t, 4.8, 960, 915, 960, 860, 'precision');
      if (conc.alpha > 0.01) {
        overlay.drawBlock(
          {
            id: 'S04_conc',
            text: '在商帅，你的同学就是你的上下游',
            x: conc.x,
            y: conc.y,
            size: 50,
            font: 'F3',
            color: '#FFFDF7',
            sculpt: 'bevel_gold',
            badgeFill: 'rgba(8, 14, 26, 0.58)',
            badgeBorder: '#E5C588',
            alpha: conc.alpha,
            blur: conc.blur,
            scaleX: conc.scaleX,
            scaleY: conc.scaleY,
          },
          t,
        );
      }
    },
    dispose() {
      stationPlaques.forEach((p) => p.dispose());
      maps.dispose();
      disposeObject3D(scene);
    },
  };
}
