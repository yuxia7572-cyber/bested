import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { createBrushedMetalMaps, createLabFloorMaps } from '../kits/pbrMaterials';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

/**
 * Multi-part Industrial Hydraulic Black-Steel Clamping Wall (beveled face + ribbed buttresses + pistons)
 */
function createHydraulicSteelWall(
  steelMat: THREE.Material,
  trimMat: THREE.Material,
  warnMat: THREE.Material,
  side: -1 | 1,
): THREE.Group {
  const g = new THREE.Group();

  // Chamfered monolithic clamp slab facing center
  const shape = new THREE.Shape();
  shape.moveTo(-0.55, -3.4);
  shape.lineTo(0.55, -3.4);
  shape.lineTo(0.55, 3.4);
  shape.lineTo(-0.55, 3.4);
  shape.closePath();

  const slabGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 5.2,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2,
  });
  slabGeo.translate(0, 0, -2.6);
  const slab = new THREE.Mesh(slabGeo, steelMat);
  slab.castShadow = true;
  slab.receiveShadow = true;
  g.add(slab);

  // Inner vertical crimson pressure edge strips
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 6.2, 0.12), warnMat);
  strip.position.set(-side * 0.62, 0, 2.55);
  g.add(strip);

  // Horizontal steel reinforcement ribs + hydraulic ram piston shafts driving from outside
  const pistonGeo = new THREE.CylinderGeometry(0.28, 0.32, 6.5, 16);
  pistonGeo.rotateZ(Math.PI / 2);
  const collarGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.36, 16);
  collarGeo.rotateZ(Math.PI / 2);

  for (const py of [-1.85, 0, 1.85]) {
    const piston = new THREE.Mesh(pistonGeo, trimMat);
    piston.position.set(side * 3.6, py, 0);
    piston.castShadow = true;
    const collar = new THREE.Mesh(collarGeo, steelMat);
    collar.position.set(side * 0.72, py, 0);
    g.add(piston, collar);
  }

  return g;
}

/**
 * S14: 供需剪刀差与 69.2% 窒息 (02:10 - 02:20)
 * Synchronized 16:9 -> 1:1 Dynamic Cinema Matte Squeeze (`getMatteOverride`) + Real 3D Hydraulic
 * Black-Steel Walls physically clamping inward around a sculpted 3D Scissors-Gap architectural
 * relief (soaring dark-steel supply wedge vs sagging crimson demand slab + crimson tension ribs)!
 */
export function createS14ScissorsGapAndSqueeze(gfx: GfxKernel): CinemaScene {
  const studioEnv = gfx.createGradientEnvMap(
    '#FAF8F2',
    '#E8E4DA',
    '#A8A295',
    new THREE.Vector3(0.3, 0.85, 0.5),
    '#FFFFFF',
    1.2,
  );

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F4F3EE');
  scene.environment = studioEnv;

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 80);
  camera.filmGauge = 36;
  camera.setFocalLength(36);

  scene.add(new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.1));
  const key = new THREE.DirectionalLight('#fff8eb', 2.6);
  key.position.set(4, 12, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 36;
  key.shadow.camera.left = -9;
  key.shadow.camera.right = 9;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -8;
  key.shadow.bias = -0.0005;
  scene.add(key);

  const redRim = new THREE.PointLight('#dc2626', 18, 22);
  redRim.position.set(0, -1.5, 4.5);
  scene.add(redRim);

  const metalMaps = createBrushedMetalMaps(512);
  const floorMaps = createLabFloorMaps(512, '#F4F2EC', '#D6D2C6');
  floorMaps.map.repeat.set(8, 8);
  floorMaps.normalMap.repeat.set(8, 8);
  floorMaps.roughnessMap.repeat.set(8, 8);

  // Macro Archival Chamber Floor & Back Drafting Wall
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    new THREE.MeshStandardMaterial({
      map: floorMaps.map,
      normalMap: floorMaps.normalMap,
      roughnessMap: floorMaps.roughnessMap,
      roughness: 0.5,
      metalness: 0.04,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.3;
  floor.receiveShadow = true;
  scene.add(floor);

  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 16),
    new THREE.MeshStandardMaterial({
      map: floorMaps.map,
      normalMap: floorMaps.normalMap,
      roughness: 0.72,
      metalness: 0.02,
    }),
  );
  backWall.position.set(0, 1.5, -3.2);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const blackSteelMat = new THREE.MeshStandardMaterial({
    color: '#0D1119',
    metalness: 0.42,
    roughness: 0.38,
    normalMap: metalMaps.normalMap,
    roughnessMap: metalMaps.roughnessMap,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#CBD5E1',
    metalness: 0.92,
    roughness: 0.16,
    normalMap: metalMaps.normalMap,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: '#B91C1C',
    emissive: '#7F1D1D',
    emissiveIntensity: 0.35,
    metalness: 0.55,
    roughness: 0.26,
    normalMap: metalMaps.normalMap,
  });

  // Left & Right 3D Hydraulic Black-Steel Clamping Walls!
  const leftWall = createHydraulicSteelWall(blackSteelMat, chromeMat, crimsonMat, -1);
  const rightWall = createHydraulicSteelWall(blackSteelMat, chromeMat, crimsonMat, 1);
  leftWall.position.set(-7.6, 0.1, 0);
  rightWall.position.set(7.6, 0.1, 0);
  scene.add(leftWall, rightWall);

  // Center 3D Extruded Scissors-Gap Sculpture (Supply soaring up vs Demand sagging down)
  const chartGroup = new THREE.Group();
  chartGroup.position.set(0, -0.35, -0.6);
  scene.add(chartGroup);

  const supplyPts: THREE.Vector3[] = [];
  const demandPts: THREE.Vector3[] = [];
  const segs = 24;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const x = -2.65 + u * 5.3;
    const ySup = -0.3 + Math.pow(u, 1.45) * 2.65;
    const yDem = -0.3 - Math.pow(u, 1.65) * 1.45;
    supplyPts.push(new THREE.Vector3(x, ySup, 0.15));
    demandPts.push(new THREE.Vector3(x, yDem, 0.15));
  }

  const supplyCurve = new THREE.CatmullRomCurve3(supplyPts);
  const supplyGeo = new THREE.TubeGeometry(supplyCurve, 64, 0.11, 12, false);
  const supplyMesh = new THREE.Mesh(supplyGeo, blackSteelMat);
  supplyMesh.castShadow = true;
  chartGroup.add(supplyMesh);

  const demandCurve = new THREE.CatmullRomCurve3(demandPts);
  const demandGeo = new THREE.TubeGeometry(demandCurve, 64, 0.11, 12, false);
  const demandMesh = new THREE.Mesh(demandGeo, crimsonMat);
  demandMesh.castShadow = true;
  chartGroup.add(demandMesh);

  // 14 Crimson Tension Struts bridging the diverging scissors gap
  const tensionStruts: Array<{ mesh: THREE.Mesh; u: number }> = [];
  for (let i = 2; i < segs; i += 2) {
    const u = i / segs;
    const topP = supplyPts[i];
    const botP = demandPts[i];
    const h = Math.max(0.1, topP.y - botP.y);
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, h, 8),
      crimsonMat,
    );
    strut.position.set(topP.x, (topP.y + botP.y) * 0.5, 0.05);
    strut.castShadow = true;
    chartGroup.add(strut);
    tensionStruts.push({ mesh: strut, u });
  }

  return {
    id: 'S14',
    getCameraRange: () => ({ near: 0.1, far: 80 }),
    getMatteOverride(t, width, height) {
      const squeeze = smoothstep(1.2, 5.2, t);
      const aspect = width / Math.max(1, height);
      const targetCropX = aspect > 1.01 ? (1 - 1 / aspect) * 0.5 : 0;
      return {
        cropX: targetCropX * squeeze,
        cropY: 0,
      };
    },
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      camera.aspect = width / Math.max(1, height);

      const squeeze = smoothstep(1.2, 5.2, t);
      // Physically clamp the two 3D black-steel hydraulic walls inward INSIDE the 1:1 frame!
      const wallX = THREE.MathUtils.lerp(7.2, 2.72, squeeze);
      leftWall.position.x = -wallX;
      rightWall.position.x = wallX;

      const drawP = smoothstep(0.55, 4.6, t);
      supplyGeo.setDrawRange(0, Math.floor(drawP * (supplyGeo.index?.count ?? 0)));
      demandGeo.setDrawRange(0, Math.floor(drawP * (demandGeo.index?.count ?? 0)));

      tensionStruts.forEach((st) => {
        const vis = smoothstep(st.u - 0.05, st.u + 0.06, drawP);
        st.mesh.scale.set(1, Math.max(0.01, vis), 1);
      });

      // Claustrophobic push-in camera with subtle hydraulic tremor at climax
      const push = smoothstep(0.0, profile.durationSec, t);
      const tremor = smoothstep(4.6, 5.6, t) * 0.035;
      camera.position.set(
        Math.sin(t * 14.0) * tremor,
        THREE.MathUtils.lerp(0.65, 0.1, push) + Math.cos(t * 11.0) * tremor,
        THREE.MathUtils.lerp(11.4, 8.6, push),
      );
      camera.lookAt(0, -0.15, -0.4);
      camera.updateProjectionMatrix();

      g.renderer.render(scene, camera);

      if (t > 1.25) sfx.cueOnce('S14_sq1', 'pneumatic_thud', 0, 0.9);
      if (t > 3.2) sfx.cueOnce('S14_sq2', 'pneumatic_thud', 1, 0.95);
      if (t > 5.1) sfx.cueOnce('S14_clamp', 'slam_impact', 2, 1.0);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      // Every text element strictly inside the center 1:1 square safe zone (x in [520, 1400])
      overlay.drawBlock(
        {
          id: 'S14_hdr',
          text: '供需剪刀差 · 存量空间物理级窒息',
          x: 960,
          y: 106,
          size: 46,
          font: 'F1',
          color: '#111827',
          badgeFill: '#FFFFFF',
          badgeBorder: '#111827',
        },
        t,
      );

      const m1 = smoothstep(1.5, 2.1, t);
      if (m1 > 0.02) {
        overlay.drawBlock(
          {
            id: 'S14_demand',
            text: `社零 ${FACTS.supplyDemand.retailSalesYoy} · 10月 ${FACTS.supplyDemand.retailOctYoy} · 民间投资 ${FACTS.supplyDemand.privateInvestYoy}`,
            x: 960,
            y: 224,
            size: 30,
            font: 'F5',
            color: '#B91C1C',
            badgeFill: 'rgba(255,255,255,0.92)',
            badgeBorder: '#DC2626',
            alpha: m1,
          },
          t,
        );
      }

      const sp69 = evalSpringStep(Math.max(0, t - 4.7), 'heavy');
      if (sp69 > 0.02) {
        overlay.drawBlock(
          {
            id: 'S14_692',
            text: `医药产能利用率 ${FACTS.supplyDemand.pharmaCapacityUtil}`,
            x: 960,
            y: 540,
            size: 64,
            font: 'F2',
            sculpt: 'bevel_crimson',
            motion: 'tremor',
            motionIntensity: 0.65,
            alpha: clamp(sp69 * 1.4, 0, 1),
            scaleX: 0.8 + sp69 * 0.2,
            scaleY: 0.8 + sp69 * 0.2,
          },
          t,
        );
      }

      const ar = smoothstep(6.0, 6.6, t);
      if (ar > 0.02) {
        overlay.drawBlock(
          {
            id: 'S14_ar',
            text: `工业应收账款 ${FACTS.supplyDemand.industrialReceivables} · 回收期 ${FACTS.supplyDemand.receivablesDays}`,
            x: 960,
            y: 895,
            size: 32,
            font: 'F5',
            color: '#FAF9F5',
            badgeFill: '#111827',
            badgeBorder: '#DC2626',
            alpha: ar,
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
