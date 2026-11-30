import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { createBrushedMetalMaps, createLabFloorMaps } from '../kits/pbrMaterials';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

/**
 * S06: 锚定上海 · 张江药谷 (00:50 - 01:00)
 * Signature Acid-Lemon (#EAF838) × Matte Obsidian-Ink 3D Topographic Architectural Relief!
 * - Sculpted 3D Huangpu River ribbon channel & concentric metallic radar calibration rings
 * - Multi-tier extruded Zhangjiang Pharma Valley innovation enclave towers (`ExtrudeGeometry` with bevels)
 * - Rotating translucent ink radar sweep blade + floating coordinate target beacon
 * - Real PCFSoftShadowMap shadows, custom acid-lemon studio IBL, `syncSceneFog`, and 3-beat stepped radar zoom camera!
 */
export function createS06ShanghaiZhangjiang(gfx: GfxKernel): CinemaScene {
  const studioEnv = gfx.createGradientEnvMap(
    '#F6FC72',
    '#EAF838',
    '#8B9618',
    new THREE.Vector3(0.42, 0.85, 0.35),
    '#FFFFFF',
    1.25,
  );

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#EAF838');
  scene.environment = studioEnv;

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 120);
  camera.filmGauge = 36;
  camera.setFocalLength(35);

  scene.add(new THREE.HemisphereLight('#ffffff', '#b8c41f', 1.1));
  const key = new THREE.DirectionalLight('#fffef0', 2.4);
  key.position.set(8, 16, 10);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 42;
  key.shadow.camera.left = -11;
  key.shadow.camera.right = 11;
  key.shadow.camera.top = 11;
  key.shadow.camera.bottom = -11;
  key.shadow.bias = -0.0005;
  scene.add(key);

  const metalMaps = createBrushedMetalMaps(512);
  const floorMaps = createLabFloorMaps(512, '#EAF838', '#C6D424');
  floorMaps.map.repeat.set(12, 12);
  floorMaps.normalMap.repeat.set(12, 12);
  floorMaps.roughnessMap.repeat.set(12, 12);

  // Macro Topographic Acid-Lemon Drafting Floor receiving crisp shadows
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(56, 56),
    new THREE.MeshStandardMaterial({
      map: floorMaps.map,
      normalMap: floorMaps.normalMap,
      roughnessMap: floorMaps.roughnessMap,
      roughness: 0.52,
      metalness: 0.04,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  scene.add(floor);

  const inkMat = new THREE.MeshStandardMaterial({
    color: '#0A0D13',
    metalness: 0.16,
    roughness: 0.62,
    normalMap: metalMaps.normalMap,
    normalScale: new THREE.Vector2(0.25, 0.25),
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: '#171C26',
    metalness: 0.18,
    roughness: 0.58,
    normalMap: metalMaps.normalMap,
    normalScale: new THREE.Vector2(0.25, 0.25),
  });
  const neonEdgeMat = new THREE.MeshBasicMaterial({ color: '#EAF838' });

  const mapGroup = new THREE.Group();
  scene.add(mapGroup);

  // 1. Sculpted 3D Huangpu River Curve Ribbon winding across Shanghai
  const riverCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-8.5, 0.04, 6.2),
    new THREE.Vector3(-3.6, 0.04, 2.5),
    new THREE.Vector3(-1.4, 0.04, -0.8),
    new THREE.Vector3(-2.1, 0.04, -3.9),
    new THREE.Vector3(1.2, 0.04, -7.8),
  ]);
  const riverMesh = new THREE.Mesh(
    new THREE.TubeGeometry(riverCurve, 64, 0.22, 8, false),
    inkMat,
  );
  riverMesh.scale.set(1, 0.22, 1);
  riverMesh.castShadow = true;
  riverMesh.receiveShadow = true;
  mapGroup.add(riverMesh);

  // 2. Stepped Topographic GIS Elevation Contours & Precision Radar Calibration Rings
  const ringRadii = [2.1, 4.1, 6.4, 8.8];
  ringRadii.forEach((r, idx) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, idx === 0 ? 0.055 : 0.032, 10, 84),
      inkMat,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.06 + idx * 0.01;
    ring.castShadow = true;
    mapGroup.add(ring);
  });

  // Crosshair precision axes
  const axisGeo = new THREE.BoxGeometry(17.6, 0.03, 0.045);
  const axX = new THREE.Mesh(axisGeo, inkMat);
  axX.position.y = 0.04;
  const axZ = new THREE.Mesh(axisGeo, inkMat);
  axZ.rotation.y = Math.PI / 2;
  axZ.position.y = 0.04;
  mapGroup.add(axX, axZ);

  // 3. Zhangjiang Pharma Valley (<20 km²) Sculpted Beveled Architectural Enclave Cluster
  const enclaveGroup = new THREE.Group();
  mapGroup.add(enclaveGroup);

  const hexShape = (r: number) => {
    const s = new THREE.Shape();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) s.moveTo(px, py);
      else s.lineTo(px, py);
    }
    s.closePath();
    return s;
  };

  // Central Zhangjiang Twin Biotech Monument Plinth & Spires
  const plinthGeo = new THREE.ExtrudeGeometry(hexShape(1.95), {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinthMesh = new THREE.Mesh(plinthGeo, slateMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  enclaveGroup.add(plinthMesh);

  const buildings: Array<{ mesh: THREE.Mesh; targetH: number; delay: number }> = [];
  const towerSpecs = [
    { x: 0.0, z: 0.0, r: 0.52, h: 2.85, delay: 0.4 },
    { x: 0.92, z: -0.45, r: 0.36, h: 2.15, delay: 0.8 },
    { x: -0.88, z: 0.52, r: 0.38, h: 1.95, delay: 1.1 },
    { x: 0.65, z: 0.88, r: 0.32, h: 1.65, delay: 1.4 },
    { x: -0.68, z: -0.82, r: 0.34, h: 1.75, delay: 1.7 },
    { x: 1.62, z: 0.32, r: 0.26, h: 1.25, delay: 2.0 },
    { x: -1.58, z: -0.22, r: 0.28, h: 1.35, delay: 2.2 },
    { x: 0.15, z: -1.55, r: 0.24, h: 1.15, delay: 2.4 },
    { x: -0.18, z: 1.52, r: 0.25, h: 1.2, delay: 2.6 },
  ];

  towerSpecs.forEach((sp, idx) => {
    const geo = new THREE.ExtrudeGeometry(hexShape(sp.r), {
      depth: sp.h,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.032,
      bevelSegments: 2,
    });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, idx === 0 ? inkMat : slateMat);
    mesh.position.set(sp.x, 0.26, sp.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    enclaveGroup.add(mesh);

    // Acid-lemon crown ring marking innovation hub peak
    const cap = new THREE.Mesh(new THREE.TorusGeometry(sp.r * 0.85, 0.025, 8, 24), neonEdgeMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.y = sp.h + 0.05;
    mesh.add(cap);

    buildings.push({ mesh, targetH: 1.0, delay: sp.delay });
  });

  // 4. Rotating 120 BPM Radar Sweep Blade hovering above the map
  const sweepShape = new THREE.Shape();
  sweepShape.moveTo(0, 0);
  sweepShape.absarc(0, 0, 8.75, 0, 0.55, false);
  sweepShape.lineTo(0, 0);
  const sweepGeo = new THREE.ShapeGeometry(sweepShape, 24);
  sweepGeo.rotateX(-Math.PI / 2);
  const sweepMesh = new THREE.Mesh(
    sweepGeo,
    new THREE.MeshBasicMaterial({
      color: '#0D1016',
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  sweepMesh.position.y = 0.14;
  mapGroup.add(sweepMesh);

  // Floating orbital beacon ring above Zhangjiang central spire
  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.04, 10, 48), inkMat);
  beaconRing.rotation.x = Math.PI / 2;
  beaconRing.position.y = 3.55;
  enclaveGroup.add(beaconRing);

  return {
    id: 'S06',
    getCameraRange: () => ({ near: 0.1, far: 120 }),
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      camera.aspect = width / Math.max(1, height);

      // 120 BPM 3-stage stepped radar zoom-in & continuous orbital descent onto Zhangjiang!
      const s1 = evalSpringStep(Math.max(0, t - 0.5), 'precision');
      const s2 = evalSpringStep(Math.max(0, t - 1.5), 'precision');
      const s3 = evalSpringStep(Math.max(0, t - 2.5), 'precision');
      const zoom = clamp((s1 + s2 + s3) / 3, 0, 1.05);
      const drift = smoothstep(0.0, profile.durationSec, t);

      const orbitAng = -0.35 + drift * 0.92;
      const dist = THREE.MathUtils.lerp(16.8, 10.6, zoom) - drift * 0.9;
      const elev = THREE.MathUtils.lerp(12.6, 6.8, zoom);
      camera.position.set(
        Math.sin(orbitAng) * dist,
        elev + Math.sin(t * 0.5) * 0.18,
        Math.cos(orbitAng) * dist,
      );
      camera.lookAt(0, 1.05, 0);
      camera.updateProjectionMatrix();

      // Extruded Zhangjiang architectural cluster rises cleanly on radar lock beats
      buildings.forEach((b) => {
        const sp = evalSpringStep(Math.max(0, t - b.delay), 'snappy');
        b.mesh.scale.set(1, Math.max(0.02, clamp(sp, 0, 1.04)), 1);
      });

      sweepMesh.rotation.y = -t * 1.85;
      beaconRing.rotation.z = t * 1.1;
      beaconRing.position.y = 3.45 + Math.sin(t * 2.6) * 0.16;

      g.renderer.render(scene, camera);

      if (t > 0.5) sfx.cueOnce('S06_z1', 'slot_tick', 0, 0.85);
      if (t > 1.5) sfx.cueOnce('S06_z2', 'slot_tick', 1, 0.9);
      if (t > 2.5) sfx.cueOnce('S06_z3', 'slot_tick', 2, 0.95);
      if (t > 3.6) sfx.cueOnce('S06_q1', 'wood_click', 0, 0.8);
      if (t > 7.45) sfx.cueOnce('S06_slam', 'pneumatic_thud', 0, 0.95);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S06_coord',
          text: 'LOCKED · 31.204°N  121.598°E · 上海 · 张江药谷',
          x: 960,
          y: 86,
          size: 32,
          font: 'F5',
          color: '#EAF838',
          emblem: 'target',
          emblemColor: '#EAF838',
          badgeFill: '#0B0C0E',
        },
        t,
      );

      const quads = [
        { id: 'q1', text: `${FACTS.shanghai.yearsInShanghai} 载沪上校友积淀`, x: 430, y: 265, at: 3.2 },
        { id: 'q2', text: `上海 ${FACTS.shanghai.clusterScale} 生物医药集群`, x: 1490, y: 265, at: 4.0 },
        { id: 'q3', text: `张江 ${FACTS.shanghai.zhangjiangArea} · ${FACTS.shanghai.zhangjiangEnterprises} 企业`, x: 430, y: 815, at: 4.8 },
        { id: 'q4', text: `产出全国 ${FACTS.shanghai.class1DrugShare} 1类创新药`, x: 1490, y: 815, at: 5.6 },
      ];
      const dimQuads = 1 - smoothstep(7.35, 7.7, t) * 0.65;
      quads.forEach((q) => {
        const sp = evalSpringStep(Math.max(0, t - q.at), 'precision');
        if (sp > 0.02) {
          overlay.drawBlock(
            {
              id: `S06_${q.id}`,
              text: q.text,
              x: q.x,
              y: q.y,
              size: 38,
              font: 'F2',
              color: '#EAF838',
              badgeFill: '#0B0C0E',
              badgeBorder: '#0B0C0E',
              motion: 'boil',
              motionIntensity: 0.65,
              alpha: Math.min(1, sp * 1.4) * dimQuads,
              scaleX: 0.82 + sp * 0.18,
              scaleY: 0.82 + sp * 0.18,
            },
            t,
          );
        }
      });

      const man = smoothstep(7.5, 7.95, t);
      if (man > 0.01) {
        overlay.drawBlock(
          {
            id: 'S06_manifesto',
            text: '上海商帅：站在中国大健康离世界最近的原点',
            x: 960,
            y: 540,
            size: 58,
            font: 'F1',
            color: '#EAF838',
            badgeFill: '#0B0C0E',
            badgeBorder: '#EAF838',
            motion: 'boil',
            motionIntensity: 0.5,
            alpha: man,
            blur: (1 - man) * 10,
          },
          t,
        );
      }
    },
    dispose() {
      metalMaps.dispose();
      floorMaps.dispose();
      studioEnv.dispose();
      disposeObject3D(scene);
    },
  };
}
