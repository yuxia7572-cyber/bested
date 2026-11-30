import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { createBrushedMetalMaps, createLabFloorMaps } from '../kits/pbrMaterials';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

/**
 * Sculpted Beveled Octagonal Architectural Glass & 24K Brass Astrolabe Deck (ZERO bare boxes)
 */
function createAstrolabeDeck(
  radius: number,
  bodyMat: THREE.Material,
  ringMat: THREE.Material,
  glowColor: string,
): THREE.Group {
  const g = new THREE.Group();

  const shape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const innerHole = new THREE.Path();
  innerHole.absarc(0, 0, radius * 0.34, 0, Math.PI * 2, true);
  shape.holes.push(innerHole);

  const deckGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  deckGeo.rotateX(-Math.PI / 2);
  const deckMesh = new THREE.Mesh(deckGeo, bodyMat);
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  g.add(deckMesh);

  const outerTorus = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.78, 0.028, 12, 64), ringMat);
  outerTorus.rotation.x = Math.PI / 2;
  outerTorus.position.y = 0.18;
  outerTorus.castShadow = true;

  const innerTorus = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.42, 0.032, 12, 48),
    new THREE.MeshBasicMaterial({ color: glowColor }),
  );
  innerTorus.rotation.x = Math.PI / 2;
  innerTorus.position.y = 0.16;
  g.add(outerTorus, innerTorus);

  const nodeGeo = new THREE.OctahedronGeometry(0.075, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const node = new THREE.Mesh(nodeGeo, ringMat);
    node.position.set(Math.cos(a) * (radius * 0.88), 0.22, Math.sin(a) * (radius * 0.88));
    node.castShadow = true;
    g.add(node);
  }

  return g;
}

/**
 * Sculpted 3D Brushed-Brass & Obsidian Efficiency Compression Pillar (McKinsey transformation gauges)
 */
function createCompressionPillar(
  baseMat: THREE.Material,
  brassMat: THREE.Material,
  accentHex: string,
): { group: THREE.Group; piston: THREE.Group; gaugeRing: THREE.Mesh } {
  const group = new THREE.Group();

  // Stepped cylindrical pedestal
  const ped = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.42, 0),
        new THREE.Vector2(0.38, 0.14),
        new THREE.Vector2(0.30, 0.20),
        new THREE.Vector2(0.01, 0.20),
      ],
      24,
    ),
    baseMat,
  );
  ped.castShadow = true;
  ped.receiveShadow = true;
  group.add(ped);

  // Outer fluted brass calibration rails (3 vertical rods)
  const rodGeo = new THREE.CylinderGeometry(0.018, 0.018, 2.35, 10);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const rod = new THREE.Mesh(rodGeo, brassMat);
    rod.position.set(Math.cos(a) * 0.28, 1.35, Math.sin(a) * 0.28);
    rod.castShadow = true;
    group.add(rod);
  }

  // Sliding internal obsidian & gold compression core piston
  const piston = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.6, 16), baseMat);
  core.position.y = 0.8;
  core.castShadow = true;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.14, 16), brassMat);
  cap.position.y = 1.65;
  cap.castShadow = true;
  piston.add(core, cap);
  piston.position.y = 0.2;
  group.add(piston);

  const gaugeRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.028, 10, 32),
    new THREE.MeshBasicMaterial({ color: accentHex }),
  );
  gaugeRing.rotation.x = Math.PI / 2;
  gaugeRing.position.y = 1.85;
  group.add(gaugeRing);

  return { group, piston, gaugeRing };
}

/**
 * S21: 企业级 AI OS 四层重构 (03:22 - 03:32)
 * True 3D Sunlit Architectural Workbench ("真 3D 实景工作台 · 效率压缩柱与四层八角塔"):
 * - Warm travertine tiled architectural studio floor & recessed gallery backdrop wall (`createLabFloorMaps`)
 * - Real PCFSoftShadowMap shadows, custom warm gallery gradient IBL, and `syncSceneFog`
 * - Left-center: 4 beveled octagonal glass & 24K brass astrolabe decks levitating on a stepped plinth
 * - Right-flank: 4 animated 3D Efficiency Compression Pillars visualizing McKinsey transformation KPIs
 * - Continuous full-duration Steadicam crane orbit & dolly across the workbench!
 */
export function createS21EnterpriseAiOsFourLayers(gfx: GfxKernel): CinemaScene {
  const studioEnv = gfx.createGradientEnvMap(
    '#FFFDF7',
    '#E8DFCE',
    '#9A8B74',
    new THREE.Vector3(0.52, 0.72, 0.45),
    '#FFF3D1',
    1.3,
  );

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F6F2E9');
  scene.environment = studioEnv;

  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 90);
  camera.filmGauge = 36;
  camera.setFocalLength(36);

  scene.add(new THREE.HemisphereLight('#fffdf5', '#b9ad99', 1.1));
  const key = new THREE.DirectionalLight('#fff5db', 2.8);
  key.position.set(7, 13, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 38;
  key.shadow.camera.left = -10;
  key.shadow.camera.right = 10;
  key.shadow.camera.top = 9;
  key.shadow.camera.bottom = -9;
  key.shadow.bias = -0.0005;
  scene.add(key);

  const fill = new THREE.DirectionalLight('#7dd3fc', 0.85);
  fill.position.set(-8, 6, -5);
  scene.add(fill);

  const maps = createBrushedMetalMaps(512);
  const floorMaps = createLabFloorMaps(512, '#F4EFE4', '#D6CCBC');
  floorMaps.map.repeat.set(10, 10);
  floorMaps.normalMap.repeat.set(10, 10);
  floorMaps.roughnessMap.repeat.set(10, 10);

  // Macro Architectural Workbench Room: travertine studio floor + recessed architectural back wall
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 42),
    new THREE.MeshStandardMaterial({
      map: floorMaps.map,
      normalMap: floorMaps.normalMap,
      roughnessMap: floorMaps.roughnessMap,
      roughness: 0.48,
      metalness: 0.06,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.35;
  floor.receiveShadow = true;
  scene.add(floor);

  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 16),
    new THREE.MeshStandardMaterial({
      color: '#EFE9DC',
      roughness: 0.82,
      metalness: 0.02,
    }),
  );
  backWall.position.set(0, 5.2, -9.5);
  backWall.receiveShadow = true;
  scene.add(backWall);

  // Architectural recessed wall pilasters catching raking warm sunlight
  const pilasterMat = new THREE.MeshStandardMaterial({ color: '#E5DDD0', roughness: 0.72, metalness: 0.04 });
  const pilasterGeo = new THREE.BoxGeometry(0.65, 14, 0.55);
  for (let i = -3; i <= 3; i++) {
    const p = new THREE.Mesh(pilasterGeo, pilasterMat);
    p.position.set(i * 4.2, 4.6, -9.2);
    p.castShadow = true;
    p.receiveShadow = true;
    scene.add(p);
  }

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#D49A34',
    metalness: 0.94,
    roughness: 0.18,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
  });
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    metalness: 0.76,
    roughness: 0.24,
    normalMap: maps.normalMap,
  });
  const stonePlinthMat = new THREE.MeshStandardMaterial({
    color: '#E7E0D2',
    metalness: 0.08,
    roughness: 0.42,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(0.15, 0.15),
  });

  // Left-Center Workbench Plinth + 4-Layer Octagonal Astrolabe Tower
  const stackGroup = new THREE.Group();
  stackGroup.position.set(-2.35, -0.35, 0.2);
  scene.add(stackGroup);

  const plinth = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(2.85, 0),
        new THREE.Vector2(2.65, 0.26),
        new THREE.Vector2(2.35, 0.36),
        new THREE.Vector2(0.01, 0.38),
      ],
      32,
    ),
    stonePlinthMat,
  );
  plinth.position.y = -2.0;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  stackGroup.add(plinth);

  const spireBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 5.6, 20),
    new THREE.MeshBasicMaterial({ color: '#F59E0B', transparent: true, opacity: 0.85 }),
  );
  spireBeam.position.y = 0.65;
  const spireHalo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, 5.6, 20),
    new THREE.MeshBasicMaterial({ color: '#FDE68A', transparent: true, opacity: 0.26 }),
  );
  spireHalo.position.y = 0.65;
  stackGroup.add(spireBeam, spireHalo);

  const layerConfigs = [
    { r: 2.28, color: '#1E293B', glow: '#94A3B8' },
    { r: 2.02, color: '#075985', glow: '#38BDF8' },
    { r: 1.76, color: '#0F766E', glow: '#34D399' },
    { r: 1.50, color: '#92400E', glow: '#FDE047' },
  ];

  const decks: THREE.Group[] = [];
  layerConfigs.forEach((cfg, i) => {
    const deckMat = new THREE.MeshPhysicalMaterial({
      color: cfg.color,
      metalness: 0.48,
      roughness: 0.18,
      transmission: 0.25,
      thickness: 0.6,
      normalMap: maps.normalMap,
    });
    const deck = createAstrolabeDeck(cfg.r, deckMat, brassMat, cfg.glow);
    deck.position.y = -1.45 + i * 0.24;
    stackGroup.add(deck);
    decks.push(deck);
  });

  const crownDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), brassMat);
  crownDiamond.position.y = 3.25;
  crownDiamond.castShadow = true;
  stackGroup.add(crownDiamond);

  // Right-Flank Workbench Efficiency Compression Pillars (4 physical calibrated brass pistons!)
  const pillarGroup = new THREE.Group();
  pillarGroup.position.set(2.85, -2.35, -1.15);
  scene.add(pillarGroup);

  const pillarConfigs = [
    { x: -1.35, z: 0.85, accent: '#38BDF8', targetScale: 0.55, at: 3.6 },
    { x: -0.45, z: 0.28, accent: '#10B981', targetScale: 0.88, at: 4.1 },
    { x: 0.45, z: -0.28, accent: '#F59E0B', targetScale: 1.18, at: 4.6 },
    { x: 1.35, z: -0.85, accent: '#D97706', targetScale: 0.65, at: 5.1 },
  ];
  const compPillars = pillarConfigs.map((pc) => {
    const cp = createCompressionPillar(obsidianMat, brassMat, pc.accent);
    cp.group.position.set(pc.x, 0, pc.z);
    pillarGroup.add(cp.group);
    return { ...cp, ...pc };
  });

  // Floating warm sunlit studio air dust motes
  const dustCount = gfx.isSoftwareGl ? 60 : 120;
  const dust = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.032, 0),
    new THREE.MeshBasicMaterial({ color: '#D49A34', transparent: true, opacity: 0.5 }),
    dustCount,
  );
  scene.add(dust);
  const dummy = new THREE.Object3D();

  return {
    id: 'S21',
    getCameraRange: () => ({ near: 0.1, far: 90 }),
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      camera.aspect = width / Math.max(1, height);

      // Continuous full-duration Steadicam crane orbit & push-in (NO static camera!)
      const glide = smoothstep(0.0, profile.durationSec, t);
      const orbitAng = THREE.MathUtils.lerp(0.64, 0.24, glide);
      const radius = THREE.MathUtils.lerp(12.2, 10.2, glide);
      camera.position.set(
        Math.sin(orbitAng) * radius + Math.sin(t * 0.35) * 0.16,
        THREE.MathUtils.lerp(4.4, 2.85, glide) + Math.cos(t * 0.3) * 0.1,
        Math.cos(orbitAng) * radius,
      );
      camera.lookAt(THREE.MathUtils.lerp(-0.55, 0.15, glide), 0.15, -0.35);
      camera.updateProjectionMatrix();

      // Levitate & counter-rotate the 4 sculpted octagonal astrolabe decks
      decks.forEach((deck, i) => {
        const at = 0.55 + i * 0.65;
        const sp = evalSpringStep(Math.max(0, t - at), 'precision');
        const targetY = -1.45 + i * 1.26;
        const startY = -1.35 + i * 0.22;
        deck.position.y = startY + (targetY - startY) * clamp(sp, 0, 1.05);
        deck.rotation.y = (i % 2 === 0 ? 1 : -1) * t * (0.22 + i * 0.06);
      });

      crownDiamond.rotation.y = t * 1.25;
      crownDiamond.position.y = 3.1 + Math.sin(t * 2.4) * 0.12;
      stackGroup.rotation.y = Math.sin(t * 0.28) * 0.14;

      // Animate Efficiency Compression Pillars compressing/expanding into target calibrated height
      compPillars.forEach((cp, idx) => {
        const sp = evalSpringStep(Math.max(0, t - cp.at), 'heavy');
        const s = THREE.MathUtils.lerp(1.0, cp.targetScale, clamp(sp, 0, 1.04));
        cp.piston.scale.set(1, s, 1);
        cp.gaugeRing.position.y = 0.25 + s * 1.68 + Math.sin(t * 2.2 + idx) * 0.04;
      });

      for (let i = 0; i < dustCount; i++) {
        dummy.position.set(
          ((i * 1.73) % 14) - 7,
          -1.6 + ((i * 0.41 + t * 0.22) % 6.2),
          ((i * 2.19) % 10) - 5,
        );
        dummy.scale.setScalar(0.55 + 0.45 * Math.sin(t * 2.6 + i));
        dummy.updateMatrix();
        dust.setMatrixAt(i, dummy.matrix);
      }
      dust.instanceMatrix.needsUpdate = true;

      g.renderer.render(scene, camera);

      if (t > 0.6) sfx.cueOnce('S21_l1', 'slot_tick', 0, 0.85);
      if (t > 1.3) sfx.cueOnce('S21_l2', 'slot_tick', 1, 0.88);
      if (t > 2.0) sfx.cueOnce('S21_l3', 'slot_tick', 2, 0.92);
      if (t > 2.7) sfx.cueOnce('S21_l4', 'crystal_ping', 3, 0.95);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S21_hdr',
          text: '企业级 AI OS 四层重构蓝图 · 拒绝孤岛工具',
          x: 960,
          y: 84,
          size: 48,
          font: 'F1',
          sculpt: 'ink_press',
          color: '#1C1917',
        },
        t,
      );

      const layerYs = [690, 545, 400, 255];
      FACTS.aiProductivity.aiOsLayers.forEach((layer, idx) => {
        const at = 0.7 + idx * 0.65;
        const sp = evalSpringStep(Math.max(0, t - at), 'precision');
        if (sp > 0.02) {
          overlay.drawBlock(
            {
              id: `S21_layer_${layer.level}`,
              text: `${layer.level} · ${layer.name}`,
              x: 1090,
              y: layerYs[idx],
              size: idx === 3 ? 38 : 34,
              font: idx === 3 ? 'F2' : 'F3',
              align: 'left',
              sculpt: 'ink_press',
              color: idx === 3 ? '#92400E' : '#1E293B',
              badgeFill: 'rgba(250, 247, 240, 0.82)',
              badgeBorder: idx === 3 ? '#D97706' : '#CBD5E1',
              alpha: clamp(sp * 1.4, 0, 1),
            },
            t,
          );
        }
      });

      const m = FACTS.aiProductivity.mckinseyMetrics;
      const kpis = [
        { id: 'k1', text: `战略规划 ${m.planningSpeed}`, x: 310, at: 3.7 },
        { id: 'k2', text: `首阶段见效 ${m.firstImpact}`, x: 740, at: 4.2 },
        { id: 'k3', text: `全员效能 ${m.productivityGain}`, x: 1180, at: 4.7 },
        { id: 'k4', text: `运营成本 ${m.costReduction}`, x: 1610, at: 5.2 },
      ];
      kpis.forEach((k) => {
        const a = smoothstep(k.at, k.at + 0.45, t);
        if (a > 0.02) {
          overlay.drawBlock(
            {
              id: `S21_${k.id}`,
              text: k.text,
              x: k.x,
              y: 915,
              size: 31,
              font: 'F5',
              color: '#1C1917',
              badgeFill: 'rgba(255, 252, 244, 0.90)',
              badgeBorder: '#D49A34',
              alpha: a,
            },
            t,
          );
        }
      });
    },
    dispose() {
      maps.dispose();
      floorMaps.dispose();
      studioEnv.dispose();
      disposeObject3D(scene);
    },
  };
}
