import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { createBrushedMetalMaps, createLabFloorMaps } from '../kits/pbrMaterials';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

/**
 * Sculpted Beveled Architectural Cleanroom Optical Customs Portal Arch (ZERO bare boxes)
 */
function createCustomsPortalArch(
  frameMat: THREE.Material,
  trimMat: THREE.Material,
  scanMat: THREE.MeshBasicMaterial,
): { group: THREE.Group; scanBar: THREE.Mesh; statusLEDs: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();

  // Outer chamfered aerodynamic arch silhouette with inner rounded aperture hole
  const shape = new THREE.Shape();
  shape.moveTo(-3.35, -2.25);
  shape.lineTo(-3.35, 1.55);
  shape.quadraticCurveTo(-3.35, 2.55, -2.35, 2.55);
  shape.lineTo(2.35, 2.55);
  shape.quadraticCurveTo(3.35, 2.55, 3.35, 1.55);
  shape.lineTo(3.35, -2.25);
  shape.lineTo(2.55, -2.25);
  shape.lineTo(2.55, 1.40);
  shape.quadraticCurveTo(2.55, 1.92, 2.02, 1.92);
  shape.lineTo(-2.02, 1.92);
  shape.quadraticCurveTo(-2.55, 1.92, -2.55, 1.40);
  shape.lineTo(-2.55, -2.25);
  shape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.055,
    bevelSegments: 2,
    curveSegments: 16,
  });
  archGeo.translate(0, 0, -0.21);
  const archMesh = new THREE.Mesh(archGeo, frameMat);
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  group.add(archMesh);

  // Inner brushed-titanium optical trim piers & ceiling emitter bar
  const pierGeo = new THREE.CylinderGeometry(0.11, 0.14, 3.85, 12);
  for (const side of [-1, 1]) {
    const pier = new THREE.Mesh(pierGeo, trimMat);
    pier.position.set(side * 2.58, -0.28, 0.24);
    pier.castShadow = true;
    group.add(pier);
  }

  const statusLEDs = new THREE.MeshBasicMaterial({ color: '#10B981' });
  const headerBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 3.2, 6, 12), statusLEDs);
  headerBar.rotation.z = Math.PI / 2;
  headerBar.position.set(0, 1.96, 0.24);
  group.add(headerBar);

  // Sweeping translucent emerald optical laser scan blade
  const scanBar = new THREE.Mesh(new THREE.PlaneGeometry(4.95, 0.12), scanMat);
  scanBar.position.set(0, 0, 0.05);
  group.add(scanBar);

  return { group, scanBar, statusLEDs };
}

/**
 * Multi-part Encrypted Clinical Data Capsule (glass housing + brass containment collars + core)
 */
function createClinicalDataCapsule(
  shellMat: THREE.Material,
  collarMat: THREE.Material,
  coreMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.72, 8, 16), shellMat);
  shell.rotation.x = Math.PI / 2;
  shell.castShadow = true;

  const core = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.68), coreMat);

  const collarGeo = new THREE.TorusGeometry(0.18, 0.026, 10, 24);
  const c1 = new THREE.Mesh(collarGeo, collarMat);
  c1.position.z = 0.28;
  const c2 = new THREE.Mesh(collarGeo, collarMat);
  c2.position.z = -0.28;

  g.add(shell, core, c1, c2);
  return g;
}

/**
 * S11: 上海跨境数据负面清单 · 洁净光学传输走廊 (01:40 - 01:50)
 * True 3D Architectural High-Key Cleanroom Optical Customs Corridor (#DCF0FA):
 * - Glossy etched cleanroom floor (`createLabFloorMaps`) + ceiling optical light baffles
 * - Real shadows, custom sky-cyan daylight gradient IBL, and `syncSceneFog`
 * - 6 sculpted beveled customs portal arches scanning 20 encrypted multi-part clinical capsules
 * - Continuous smooth camera fly-through with gentle banking roll!
 */
export function createS11ShanghaiDataPolicy(gfx: GfxKernel): CinemaScene {
  const cleanroomEnv = gfx.createGradientEnvMap(
    '#F0F9FF',
    '#CBEAFD',
    '#93C5FD',
    new THREE.Vector3(0.35, 0.85, 0.40),
    '#FFFFFF',
    1.35,
  );

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#DCF0FA');
  scene.environment = cleanroomEnv;

  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 110);
  camera.filmGauge = 36;
  camera.setFocalLength(32);

  scene.add(new THREE.HemisphereLight('#ffffff', '#bae6fd', 1.1));
  const key = new THREE.DirectionalLight('#ffffff', 2.4);
  key.position.set(5, 11, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 40;
  key.shadow.camera.left = -9;
  key.shadow.camera.right = 9;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -8;
  key.shadow.bias = -0.0004;
  scene.add(key);

  const emeraldAccent = new THREE.PointLight('#34d399', 16, 26);
  emeraldAccent.position.set(0, 1.5, -5);
  scene.add(emeraldAccent);

  const metalMaps = createBrushedMetalMaps(512);
  const floorMaps = createLabFloorMaps(512, '#EAF6FD', '#BAE6FD');
  floorMaps.map.repeat.set(6, 18);
  floorMaps.normalMap.repeat.set(6, 18);
  floorMaps.roughnessMap.repeat.set(6, 18);

  // Macro Cleanroom Corridor Floor & Ceiling Optical Baffles
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 68),
    new THREE.MeshStandardMaterial({
      map: floorMaps.map,
      normalMap: floorMaps.normalMap,
      roughnessMap: floorMaps.roughnessMap,
      roughness: 0.24,
      metalness: 0.14,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -2.25, -14);
  floor.receiveShadow = true;
  scene.add(floor);

  // Luminous guide rails embedded into the cleanroom floor
  const railMat = new THREE.MeshBasicMaterial({ color: '#0284C7', transparent: true, opacity: 0.65 });
  const railGeo = new THREE.PlaneGeometry(0.09, 64);
  railGeo.rotateX(-Math.PI / 2);
  for (const rx of [-1.45, 0, 1.45]) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(rx, -2.23, -14);
    scene.add(rail);
  }

  // Ceiling light strips receding down the corridor
  const ceilMat = new THREE.MeshBasicMaterial({ color: '#F0F9FF' });
  const ceilGeo = new THREE.BoxGeometry(2.8, 0.08, 0.35);
  for (let i = 0; i < 12; i++) {
    const baffle = new THREE.Mesh(ceilGeo, ceilMat);
    baffle.position.set(0, 3.2, 5 - i * 3.2);
    scene.add(baffle);
  }

  const archFrameMat = new THREE.MeshStandardMaterial({
    color: '#0369A1',
    metalness: 0.72,
    roughness: 0.22,
    normalMap: metalMaps.normalMap,
    roughnessMap: metalMaps.roughnessMap,
  });
  const archTrimMat = new THREE.MeshStandardMaterial({
    color: '#E0F2FE',
    metalness: 0.85,
    roughness: 0.18,
    normalMap: metalMaps.normalMap,
  });

  // 6 Sculpted Beveled Customs Portal Arches
  const gates: Array<{
    arch: ReturnType<typeof createCustomsPortalArch>;
    scanMat: THREE.MeshBasicMaterial;
  }> = [];
  for (let i = 0; i < 6; i++) {
    const scanMat = new THREE.MeshBasicMaterial({
      color: '#10B981',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const arch = createCustomsPortalArch(archFrameMat, archTrimMat, scanMat);
    arch.group.position.set(0, 0, 3.2 - i * 3.4);
    scene.add(arch.group);
    gates.push({ arch, scanMat });
  }

  // 20 Sculpted Multi-Part Encrypted Clinical Data Capsules streaming through the customs gates
  const shellGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#E0F2FE',
    metalness: 0.12,
    roughness: 0.08,
    transmission: 0.65,
    thickness: 0.5,
    ior: 1.48,
  });
  const collarBrassMat = new THREE.MeshStandardMaterial({
    color: '#D49A34',
    metalness: 0.92,
    roughness: 0.18,
    normalMap: metalMaps.normalMap,
  });
  const cyanCoreMat = new THREE.MeshBasicMaterial({ color: '#0284C7' });
  const emeraldCoreMat = new THREE.MeshBasicMaterial({ color: '#059669' });

  const packets: Array<{ group: THREE.Group; laneX: number; laneY: number; offset: number }> = [];
  for (let i = 0; i < 20; i++) {
    const isVerified = i % 3 !== 0;
    const cap = createClinicalDataCapsule(
      shellGlassMat,
      collarBrassMat,
      isVerified ? cyanCoreMat : emeraldCoreMat,
    );
    scene.add(cap);
    packets.push({
      group: cap,
      laneX: ((i % 3) - 1) * 1.45,
      laneY: ((Math.floor(i / 3) % 2) - 0.5) * 1.35 + 0.1,
      offset: i * 1.05,
    });
  }

  return {
    id: 'S11',
    getCameraRange: () => ({ near: 0.1, far: 110 }),
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      camera.aspect = width / Math.max(1, height);

      gates.forEach((gate, i) => {
        gate.arch.scanBar.position.y = Math.sin(t * 3.4 + i * 1.1) * 1.75;
        gate.scanMat.opacity = 0.25 + 0.35 * Math.abs(Math.cos(t * 3.4 + i));
      });

      packets.forEach((p) => {
        const z = 8.2 - ((t * 4.8 + p.offset) % 23.0);
        p.group.position.set(p.laneX, p.laneY + Math.sin(t * 2.5 + p.offset) * 0.08, z);
        p.group.rotation.z = t * 0.9 + p.offset;
      });

      // Continuous 3/4 architectural fly-through revealing elongated clinical pods & portal arches
      const fly = smoothstep(0.0, profile.durationSec, t);
      camera.position.set(
        1.15 + Math.sin(t * 0.38) * 0.45,
        0.55 + Math.cos(t * 0.32) * 0.14,
        10.4 - fly * 4.8,
      );
      camera.lookAt(-0.25, 0.05, camera.position.z - 11.5);
      camera.updateProjectionMatrix();

      g.renderer.render(scene, camera);

      if (t > 1.2) sfx.cueOnce('S11_s1', 'crystal_ping', 0, 0.85);
      if (t > 3.2) sfx.cueOnce('S11_s2', 'slot_tick', 1, 0.85);
      if (t > 5.4) sfx.cueOnce('S11_ok', 'crystal_ping', 2, 0.95);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S11_badge',
          text: `${FACTS.shanghai.dataPolicyDate} · 制度级绿色通行证`,
          x: 960,
          y: 90,
          size: 36,
          font: 'F5',
          color: '#FFFFFF',
          emblem: 'lock_open',
          emblemColor: '#34D399',
          badgeFill: '#0C4A6E',
          badgeBorder: '#0284C7',
        },
        t,
      );

      const sp = evalSpringStep(Math.max(0, t - 1.3), 'precision');
      if (sp > 0.02) {
        overlay.drawBlock(
          {
            id: 'S11_title',
            text: FACTS.shanghai.dataPolicyName,
            x: 960,
            y: 215,
            size: 54,
            font: 'F1',
            color: '#0C4A6E',
            badgeFill: 'rgba(255, 255, 255, 0.92)',
            badgeBorder: '#0284C7',
            alpha: clamp(sp * 1.35, 0, 1),
          },
          t,
        );
      }

      const steps = [
        { id: 'c1', text: '多中心临床数据合规直出', x: 420, at: 3.0 },
        { id: 'c2', text: '负面清单外 · 备案即出境', x: 960, at: 4.0 },
        { id: 'c3', text: '直连 FDA / EMA 国际注册', x: 1500, at: 5.0 },
      ];
      steps.forEach((s) => {
        const a = smoothstep(s.at, s.at + 0.5, t);
        if (a > 0.02) {
          overlay.drawBlock(
            {
              id: `S11_${s.id}`,
              text: s.text,
              x: s.x,
              y: 915,
              size: 31,
              font: 'F4',
              color: '#FFFFFF',
              badgeFill: '#0369A1',
              badgeBorder: '#34D399',
              alpha: a,
            },
            t,
          );
        }
      });
    },
    dispose() {
      metalMaps.dispose();
      floorMaps.dispose();
      cleanroomEnv.dispose();
      disposeObject3D(scene);
    },
  };
}
