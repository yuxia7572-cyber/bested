import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { createBrushedMetalMaps, createLabFloorMaps } from '../kits/pbrMaterials';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

/**
 * S09: 流量入口彻底变天 (01:20 - 01:30)
 * True 3D Sculpted Brushed-Brass & Optical-Glass Filtration Funnel inside a Warm Parchment Gallery (#EBE6DD):
 * - Multi-part LatheGeometry glass funnel + machined brass ribs & crimson laser sieve ring
 * - Real shadows on etched archival stone floor (`createLabFloorMaps`), custom warm IBL, `syncSceneFog`
 * - 260 3D beveled cards falling into the aperture: 95% rejected into ash, 5% gleaming 24K gold gliding down!
 * - Continuous full-duration crane sweep tracking from upper funnel mouth down to golden trust channel.
 */
export function createS09TrafficShiftAndAeo(gfx: GfxKernel): CinemaScene {
  const galleryEnv = gfx.createGradientEnvMap(
    '#FAF7F0',
    '#E5DED2',
    '#A89D8E',
    new THREE.Vector3(0.45, 0.82, 0.45),
    '#FFF6DE',
    1.25,
  );

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#EBE6DD');
  scene.environment = galleryEnv;

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 80);
  camera.filmGauge = 36;
  camera.setFocalLength(35);

  scene.add(new THREE.HemisphereLight('#fffdf8', '#c7bfb2', 1.15));
  const key = new THREE.DirectionalLight('#fff5dc', 2.45);
  key.position.set(6, 12, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 36;
  key.shadow.camera.left = -9;
  key.shadow.camera.right = 9;
  key.shadow.camera.top = 9;
  key.shadow.camera.bottom = -9;
  key.shadow.bias = -0.0004;
  scene.add(key);

  const metalMaps = createBrushedMetalMaps(512);
  const floorMaps = createLabFloorMaps(512, '#EDE8DE', '#D4CCC0');
  floorMaps.map.repeat.set(10, 10);
  floorMaps.normalMap.repeat.set(10, 10);
  floorMaps.roughnessMap.repeat.set(10, 10);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 38),
    new THREE.MeshStandardMaterial({
      map: floorMaps.map,
      normalMap: floorMaps.normalMap,
      roughnessMap: floorMaps.roughnessMap,
      roughness: 0.48,
      metalness: 0.05,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.35;
  floor.receiveShadow = true;
  scene.add(floor);

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#C8963E',
    metalness: 0.92,
    roughness: 0.2,
    normalMap: metalMaps.normalMap,
    roughnessMap: metalMaps.roughnessMap,
  });
  const inkMetalMat = new THREE.MeshStandardMaterial({
    color: '#181C24',
    metalness: 0.78,
    roughness: 0.28,
    normalMap: metalMaps.normalMap,
  });
  const funnelGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#FFFDF7',
    metalness: 0.06,
    roughness: 0.1,
    transmission: 0.74,
    thickness: 0.5,
    ior: 1.5,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
  });

  // Sculpted 3D Optical Glass & Machined Brass Filtration Funnel Assembly
  const funnelGroup = new THREE.Group();
  scene.add(funnelGroup);

  const funnelProfile = [
    new THREE.Vector2(0.58, -3.1),
    new THREE.Vector2(0.58, -0.35),
    new THREE.Vector2(0.82, 0.05),
    new THREE.Vector2(2.65, 2.35),
    new THREE.Vector2(2.85, 2.55),
  ];
  const funnelGlass = new THREE.Mesh(new THREE.LatheGeometry(funnelProfile, 48), funnelGlassMat);
  funnelGroup.add(funnelGlass);

  // Structural brass collars & 8 vertical structural ribs framing the funnel
  const topRim = new THREE.Mesh(new THREE.TorusGeometry(2.82, 0.065, 14, 64), brassMat);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 2.52;
  topRim.castShadow = true;

  const midRim = new THREE.Mesh(new THREE.TorusGeometry(1.74, 0.045, 12, 56), inkMetalMat);
  midRim.rotation.x = Math.PI / 2;
  midRim.position.y = 1.2;
  midRim.castShadow = true;

  const neckRim = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.055, 12, 48), brassMat);
  neckRim.rotation.x = Math.PI / 2;
  neckRim.position.y = -0.25;
  neckRim.castShadow = true;

  const baseRim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.075, 12, 48), inkMetalMat);
  baseRim.rotation.x = Math.PI / 2;
  baseRim.position.y = -3.12;
  baseRim.castShadow = true;

  // Crimson AI Sieve Laser Ring illuminating the filtration neck
  const sieveMat = new THREE.MeshBasicMaterial({ color: '#DC2626', transparent: true, opacity: 0.9 });
  const sieveRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.036, 10, 48), sieveMat);
  sieveRing.rotation.x = Math.PI / 2;
  sieveRing.position.y = -0.15;

  funnelGroup.add(topRim, midRim, neckRim, baseRim, sieveRing);

  // 8 Machined Rib Struts connecting top rim to neck collar
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p0 = new THREE.Vector3(Math.cos(a) * 2.82, 2.52, Math.sin(a) * 2.82);
    const p1 = new THREE.Vector3(Math.cos(a) * 0.66, -0.25, Math.sin(a) * 0.66);
    const p2 = new THREE.Vector3(Math.cos(a) * 0.66, -3.12, Math.sin(a) * 0.66);
    const ribCurve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const rib = new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 24, 0.025, 8, false), inkMetalMat);
    rib.castShadow = true;
    funnelGroup.add(rib);
  }

  // 240 3D beveled card tiles falling into the funnel (95% rejected into muted ash, 5% gleaming gold!)
  const sheetCount = 240;
  const sheetGeo = new THREE.BoxGeometry(0.32, 0.42, 0.025);
  const sheetMat = new THREE.MeshStandardMaterial({
    roughness: 0.35,
    metalness: 0.32,
  });
  const inst = new THREE.InstancedMesh(sheetGeo, sheetMat, sheetCount);
  inst.castShadow = true;
  const cGold = new THREE.Color('#eab308');
  const cFluff = new THREE.Color('#9ca3af');
  const cDead = new THREE.Color('#475569');
  const dummy = new THREE.Object3D();

  const meta = Array.from({ length: sheetCount }, (_, i) => {
    const isGold = i % 20 === 0;
    const ang = ((i * 137.5) % 360) * (Math.PI / 180);
    return {
      isGold,
      seed: ((i * 73) % 100) / 100,
      ang,
      rad: 0.45 + (((i * 29) % 100) / 100) * 1.95,
      speed: 0.22 + ((i * 19) % 100) / 360,
      ejectDir: i % 2 === 0 ? 1 : -1,
    };
  });

  for (let i = 0; i < sheetCount; i++) {
    inst.setColorAt(i, meta[i].isGold ? cGold : cFluff);
  }
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  scene.add(inst);

  return {
    id: 'S09',
    getCameraRange: () => ({ near: 0.1, far: 80 }),
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      camera.aspect = width / Math.max(1, height);

      // Full-duration orbiting crane sweep from funnel aperture down into the golden channel!
      const sweep = smoothstep(0.0, profile.durationSec, t);
      const orbit = THREE.MathUtils.lerp(-0.45, 0.48, sweep);
      const dist = THREE.MathUtils.lerp(10.4, 8.6, sweep);
      camera.position.set(
        Math.sin(orbit) * dist,
        THREE.MathUtils.lerp(2.45, -0.35, sweep) + Math.sin(t * 0.45) * 0.14,
        Math.cos(orbit) * dist,
      );
      camera.lookAt(0, THREE.MathUtils.lerp(0.65, -0.65, sweep), 0);
      camera.updateProjectionMatrix();

      funnelGroup.rotation.y = t * 0.16;
      const gateOn = smoothstep(1.1, 2.0, t);
      sieveMat.opacity = gateOn * (0.65 + 0.35 * Math.sin(t * 7.0));

      for (let i = 0; i < sheetCount; i++) {
        const m = meta[i];
        const cycle = (t * m.speed + m.seed) % 1;
        let x: number;
        let y: number;
        let z: number;
        let rx = cycle * 4.0 + m.seed * 6.0;
        let ry = t * 1.8 + i;
        let scale = 1.0;

        if (cycle < 0.52) {
          const u = cycle / 0.52;
          const r = m.rad * (1 - u * 0.78);
          x = Math.cos(m.ang + u * 1.2) * r;
          z = Math.sin(m.ang + u * 1.2) * r;
          y = 3.6 - u * 3.85;
        } else if (m.isGold) {
          const u = (cycle - 0.52) / 0.48;
          x = Math.sin(u * 5.0 + i) * 0.14;
          z = Math.cos(u * 5.0 + i) * 0.14;
          y = -0.25 - u * 3.0;
          rx = 0;
          ry = t * 1.8;
          scale = 1.35;
        } else {
          const u = (cycle - 0.52) / 0.48;
          const ejectR = 0.85 + u * 4.2;
          x = Math.cos(m.ang) * ejectR;
          z = Math.sin(m.ang) * ejectR;
          y = -0.25 - u * 2.55 + Math.sin(u * 4.0) * 0.35;
          scale = Math.max(0.25, 1.0 - u * 0.72);
        }

        dummy.position.set(x, y, z);
        dummy.rotation.set(rx, ry, m.seed * 3.0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, m.isGold ? cGold : cycle > 0.52 ? cDead : cFluff);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

      g.renderer.render(scene, camera);

      if (t > 0.9) sfx.cueOnce('S09_f1', 'paper_flip', 0, 0.85);
      if (t > 3.2) sfx.cueOnce('S09_drop', 'pneumatic_thud', 1, 0.95);
      if (t > 6.0) sfx.cueOnce('S09_gold', 'crystal_ping', 2, 0.9);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S09_top',
          text: `流量入口彻底变天 · ${FACTS.aiProductivity.aiSearchPenetration} 决策已由 AI 答案引擎接管`,
          x: 960,
          y: 86,
          size: 44,
          font: 'F1',
          color: '#141519',
          badgeFill: '#FAF9F5',
          badgeBorder: '#141519',
        },
        t,
      );

      const sp1 = evalSpringStep(Math.max(0, t - 2.5), 'heavy');
      if (sp1 > 0.02) {
        overlay.drawBlock(
          {
            id: 'S09_95',
            text: `${FACTS.aiProductivity.fluffInvalidRate} 传统水文失效`,
            x: 375,
            y: 520,
            size: 58,
            font: 'F2',
            sculpt: 'bevel_crimson',
            motion: 'tremor',
            motionIntensity: 0.42,
            alpha: clamp(sp1 * 1.4, 0, 1),
            scaleX: 0.82 + sp1 * 0.18,
            scaleY: 0.82 + sp1 * 0.18,
          },
          t,
        );
      }

      const sp2 = evalSpringStep(Math.max(0, t - 4.1), 'precision');
      if (sp2 > 0.02) {
        overlay.drawBlock(
          {
            id: 'S09_gov',
            text: `${FACTS.aiProductivity.sourceGovernanceDate} 权威信源治理上线`,
            x: 1540,
            y: 520,
            size: 38,
            font: 'F5',
            color: '#FAF9F5',
            emblem: 'shield',
            emblemColor: '#FDE047',
            badgeFill: '#141519',
            alpha: clamp(sp2 * 1.3, 0, 1),
          },
          t,
        );
      }

      const sp3 = smoothstep(5.8, 6.4, t);
      if (sp3 > 0.02) {
        overlay.drawBlock(
          {
            id: 'S09_verdict',
            text: '唯有可验真临床与学术证据，方能进入 AI 信任白名单',
            x: 960,
            y: 940,
            size: 40,
            font: 'F3',
            color: '#141519',
            badgeFill: '#FDE047',
            badgeBorder: '#141519',
            alpha: sp3,
          },
          t,
        );
      }
    },
    dispose() {
      metalMaps.dispose();
      floorMaps.dispose();
      galleryEnv.dispose();
      disposeObject3D(scene);
    },
  };
}
