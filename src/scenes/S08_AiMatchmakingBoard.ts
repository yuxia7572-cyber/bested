import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { createBrushedMetalMaps, createLabFloorMaps } from '../kits/pbrMaterials';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

/**
 * S08: AI 四维路由生态展台 (01:10 - 01:20)
 * True 3D Sunlit Architectural Lavender-Stone Switchboard Stage (#EDE7F8):
 * - Etched lavender-stone studio floor & recessed gallery backdrop (`createLabFloorMaps`)
 * - Real shadows, custom lavender daylight IBL, `syncSceneFog`, and continuous Steadicam orbit/dolly
 * - Beveled multi-part titanium & glass routing consoles linked by illuminated Bezier patch cables
 * - Warm-tech narrative: "AI 提前计划饭局重点 · 兼得温度与效率"
 */
export function createS08AiMatchmakingBoard(gfx: GfxKernel): CinemaScene {
  const lavenderEnv = gfx.createGradientEnvMap(
    '#FAF8FF',
    '#E8E0F7',
    '#B5A7D6',
    new THREE.Vector3(0.45, 0.82, 0.5),
    '#FFF5E0',
    1.25,
  );

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#EDE7F8');
  scene.environment = lavenderEnv;

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 80);
  camera.filmGauge = 36;
  camera.setFocalLength(36);

  scene.add(new THREE.HemisphereLight('#ffffff', '#c4b5fd', 1.15));
  const key = new THREE.DirectionalLight('#fff8eb', 2.45);
  key.position.set(6, 12, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 36;
  key.shadow.camera.left = -9;
  key.shadow.camera.right = 9;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -8;
  key.shadow.bias = -0.0004;
  scene.add(key);

  const maps = createBrushedMetalMaps(512);
  const floorMaps = createLabFloorMaps(512, '#F1ECF9', '#D1C7E8');
  floorMaps.map.repeat.set(10, 10);
  floorMaps.normalMap.repeat.set(10, 10);
  floorMaps.roughnessMap.repeat.set(10, 10);

  // Macro Architectural Stage Floor & Recessed Back Panel
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 38),
    new THREE.MeshStandardMaterial({
      map: floorMaps.map,
      normalMap: floorMaps.normalMap,
      roughnessMap: floorMaps.roughnessMap,
      roughness: 0.42,
      metalness: 0.08,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.85;
  floor.receiveShadow = true;
  scene.add(floor);

  const backPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 16),
    new THREE.MeshStandardMaterial({
      map: floorMaps.map,
      normalMap: floorMaps.normalMap,
      roughness: 0.65,
      metalness: 0.04,
    }),
  );
  backPanel.position.set(0, 2.5, -4.5);
  backPanel.receiveShadow = true;
  scene.add(backPanel);

  const boardGroup = new THREE.Group();
  scene.add(boardGroup);

  // Sculpted Beveled Architectural Switchboard Console Backplate
  const plateShape = new THREE.Shape();
  const pw = 4.65;
  const ph = 2.55;
  const pr = 0.28;
  plateShape.moveTo(-pw + pr, -ph);
  plateShape.lineTo(pw - pr, -ph);
  plateShape.quadraticCurveTo(pw, -ph, pw, -ph + pr);
  plateShape.lineTo(pw, ph - pr);
  plateShape.quadraticCurveTo(pw, ph, pw - pr, ph);
  plateShape.lineTo(-pw + pr, ph);
  plateShape.quadraticCurveTo(-pw, ph, -pw, ph - pr);
  plateShape.lineTo(-pw, -ph + pr);
  plateShape.quadraticCurveTo(-pw, -ph, -pw + pr, -ph);

  const backplateGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.055,
    bevelSegments: 3,
  });
  backplateGeo.translate(0, 0, -0.34);
  const backplate = new THREE.Mesh(
    backplateGeo,
    new THREE.MeshStandardMaterial({
      color: '#FAF8FF',
      metalness: 0.14,
      roughness: 0.28,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(0.14, 0.14),
    }),
  );
  backplate.castShadow = true;
  backplate.receiveShadow = true;
  boardGroup.add(backplate);

  const rowsY = [1.75, 0.58, -0.58, -1.75];
  const cableColors = ['#4f46e5', '#0ea5e9', '#10b981', '#ea580c'];
  const plugMeshes: THREE.Mesh[] = [];
  const cables: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }> = [];

  const socketGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.32, 0),
      new THREE.Vector2(0.28, 0.14),
      new THREE.Vector2(0.22, 0.26),
      new THREE.Vector2(0.14, 0.28),
      new THREE.Vector2(0.01, 0.26),
    ],
    24,
  );
  socketGeo.rotateX(Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(0.26, 0.042, 12, 32);
  const socketMat = new THREE.MeshStandardMaterial({
    color: '#1e1b4b',
    metalness: 0.78,
    roughness: 0.24,
    normalMap: maps.normalMap,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#D49A34',
    metalness: 0.92,
    roughness: 0.18,
    normalMap: maps.normalMap,
  });

  const targets = [1, 3, 0, 2];

  rowsY.forEach((y, i) => {
    const leftSocket = new THREE.Mesh(socketGeo, socketMat);
    leftSocket.position.set(-3.85, y, -0.06);
    leftSocket.castShadow = true;
    boardGroup.add(leftSocket);

    const rightSocket = new THREE.Mesh(socketGeo, socketMat);
    rightSocket.position.set(3.85, y, -0.06);
    rightSocket.castShadow = true;
    boardGroup.add(rightSocket);

    const leftRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshStandardMaterial({ color: cableColors[i], emissive: cableColors[i], emissiveIntensity: 0.45 }),
    );
    leftRing.position.set(-3.85, y, 0.16);
    boardGroup.add(leftRing);

    const rightRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshStandardMaterial({ color: cableColors[targets.indexOf(i)], metalness: 0.55, roughness: 0.28 }),
    );
    rightRing.position.set(3.85, y, 0.16);
    boardGroup.add(rightRing);

    const start = new THREE.Vector3(-3.8, y, 0.18);
    const mid1 = new THREE.Vector3(-1.3, y * 0.55, 0.98 + (i % 2) * 0.32);
    const mid2 = new THREE.Vector3(1.3, rowsY[targets[i]] * 0.55, 0.98 + ((i + 1) % 2) * 0.32);
    const end = new THREE.Vector3(3.8, rowsY[targets[i]], 0.18);

    const curve = new THREE.CubicBezierCurve3(start, mid1, mid2, end);
    const tubeGeo = new THREE.TubeGeometry(curve, 48, 0.075, 12, false);
    const mat = new THREE.MeshStandardMaterial({
      color: cableColors[i],
      emissive: cableColors[i],
      emissiveIntensity: 0.25,
      metalness: 0.35,
      roughness: 0.26,
    });
    const cableMesh = new THREE.Mesh(tubeGeo, mat);
    cableMesh.castShadow = true;
    boardGroup.add(cableMesh);
    cables.push({ mesh: cableMesh, mat });

    const plug = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 1),
      new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: cableColors[i], emissiveIntensity: 1.25 }),
    );
    plug.userData = { curve };
    boardGroup.add(plug);
    plugMeshes.push(plug);
  });

  // Central Sculpted Octagonal Titanium & Brass AI Core Router
  const hubShape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * 1.02;
    const y = Math.sin(a) * 1.02;
    if (i === 0) hubShape.moveTo(x, y);
    else hubShape.lineTo(x, y);
  }
  hubShape.closePath();
  const hubGeo = new THREE.ExtrudeGeometry(hubShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  const hubMesh = new THREE.Mesh(
    hubGeo,
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.88,
      roughness: 0.18,
      normalMap: maps.normalMap,
      roughnessMap: maps.roughnessMap,
    }),
  );
  hubMesh.position.set(0, 0, 0.45);
  hubMesh.castShadow = true;
  boardGroup.add(hubMesh);

  const hubBrassRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.045, 12, 48), brassMat);
  hubBrassRing.position.set(0, 0, 0.88);
  boardGroup.add(hubBrassRing);

  const hubHalo = new THREE.Mesh(
    new THREE.TorusGeometry(1.16, 0.036, 12, 48),
    new THREE.MeshBasicMaterial({ color: '#4f46e5' }),
  );
  hubHalo.position.set(0, 0, 0.9);
  boardGroup.add(hubHalo);

  return {
    id: 'S08',
    getCameraRange: () => ({ near: 0.1, far: 80 }),
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      camera.aspect = width / Math.max(1, height);

      // Continuous full-duration Steadicam orbit & dolly across the 3D switchboard stage!
      const sweep = smoothstep(0.0, profile.durationSec, t);
      const ang = THREE.MathUtils.lerp(-0.24, 0.22, sweep);
      const dist = THREE.MathUtils.lerp(10.6, 8.8, sweep);
      camera.position.set(
        Math.sin(ang) * dist,
        0.55 - sweep * 0.35 + Math.sin(t * 0.45) * 0.14,
        Math.cos(ang) * dist,
      );
      camera.lookAt(0, -0.05, 0.2);
      camera.updateProjectionMatrix();

      cables.forEach((c, idx) => {
        const at = 0.95 + idx * 0.95;
        const sp = evalSpringStep(Math.max(0, t - at), 'precision');
        const drawCount = Math.floor(clamp(sp, 0, 1) * (c.mesh.geometry.index?.count ?? 0));
        c.mesh.geometry.setDrawRange(0, drawCount);
        c.mat.emissiveIntensity = 0.2 + 0.5 * Math.max(0, Math.sin(t * 4.0 - idx));

        const plug = plugMeshes[idx];
        const curve = plug.userData.curve as THREE.CubicBezierCurve3;
        if (sp > 0.04) {
          plug.visible = true;
          const u = sp < 0.98 ? clamp(sp, 0, 1) : ((t * 0.72 + idx * 0.25) % 1);
          plug.position.copy(curve.getPoint(u));
          plug.rotation.y = t * 3.0;
        } else {
          plug.visible = false;
        }
      });

      hubMesh.rotation.z = t * 0.32;
      hubBrassRing.rotation.z = -t * 0.55;
      const hubPulse = 1 + Math.sin(t * 6.283) * 0.04;
      hubHalo.scale.set(hubPulse, hubPulse, 1);

      g.renderer.render(scene, camera);

      if (t > 1.0) sfx.cueOnce('S08_p1', 'slot_tick', 0, 0.9);
      if (t > 1.95) sfx.cueOnce('S08_p2', 'slot_tick', 1, 0.9);
      if (t > 2.9) sfx.cueOnce('S08_p3', 'slot_tick', 2, 0.95);
      if (t > 3.85) sfx.cueOnce('S08_p4', 'slot_tick', 3, 1.0);
      if (t > 5.6) sfx.cueOnce('S08_done', 'crystal_ping', 4, 0.9);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S08_hdr',
          text: 'AI 四维路由生态展台 · 提前计划饭局重点 · 兼得温度与效率',
          x: 960,
          y: 84,
          size: 40,
          font: 'F1',
          color: '#1E1B4B',
          emblem: 'spark',
          emblemColor: '#4F46E5',
          badgeFill: '#FFFFFF',
          badgeBorder: '#4F46E5',
        },
        t,
      );

      const leftLabels = ['01 创新药管线 / 临床需求', '02 CMO / 智造富余产能', '03 三甲医院与商业渠道', '04 海外 BD / 合规牌照'];
      const rightLabels = ['精准匹配 · 张江临床 CRO', '精准匹配 · 粤港澳智造基地', '精准匹配 · 24省流通总代', '精准匹配 · 欧美注册与 BD'];
      const ys = [312, 464, 616, 768];

      leftLabels.forEach((lbl, i) => {
        const a = smoothstep(0.35 + i * 0.25, 0.75 + i * 0.25, t);
        if (a > 0.02) {
          overlay.drawBlock(
            {
              id: `S08_l${i}`,
              text: lbl,
              x: 275,
              y: ys[i],
              size: 26,
              font: 'F4',
              color: '#1E1B4B',
              badgeFill: 'rgba(255,255,255,0.92)',
              badgeBorder: '#CBD5E1',
              alpha: a,
            },
            t,
          );
        }
      });

      rightLabels.forEach((lbl, i) => {
        const at = 1.6 + i * 0.95;
        const sp = evalSpringStep(Math.max(0, t - at), 'precision');
        if (sp > 0.02) {
          overlay.drawBlock(
            {
              id: `S08_r${i}`,
              text: lbl,
              x: 1640,
              y: ys[i],
              size: 26,
              font: 'F4',
              color: '#FFFFFF',
              badgeFill: '#1E1B4B',
              badgeBorder: '#4F46E5',
              alpha: clamp(sp * 1.3, 0, 1),
            },
            t,
          );
        }
      });

      const badge = evalSpringStep(Math.max(0, t - 5.4), 'heavy');
      if (badge > 0.02) {
        overlay.drawBlock(
          {
            id: 'S08_lockup',
            text: '< 1.0s  四维跨域秒级撮合 · 让相聚直奔主题',
            x: 960,
            y: 945,
            size: 42,
            font: 'F2',
            sculpt: 'sticker_poster',
            color: '#FDE047',
            alpha: clamp(badge * 1.4, 0, 1),
            scaleX: 0.82 + badge * 0.18,
            scaleY: 0.82 + badge * 0.18,
          },
          t,
        );
      }
    },
    dispose() {
      maps.dispose();
      floorMaps.dispose();
      lavenderEnv.dispose();
      disposeObject3D(scene);
    },
  };
}
