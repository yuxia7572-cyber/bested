import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { createBrushedMetalMaps } from '../kits/pbrMaterials';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

const CYBER_HAZE_VERT = /* glsl */ `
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
 * Blade Runner 2049 Volumetric Amber Sodium-Vapor & Cyber-Indigo Megastructure Sky
 * Eliminates the flat steel-cube grid with atmospheric volumetric haze, neon light shafts, and cinema depth.
 */
const CYBER_HAZE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime;
out vec4 fragColor;

void main() {
  float y = clamp(vUv.y, 0.0, 1.0);
  vec3 deepIndigo = vec3(0.03, 0.05, 0.11);
  vec3 hazeSlate  = vec3(0.11, 0.14, 0.22);
  vec3 amberMist  = vec3(0.76, 0.34, 0.10);

  vec3 col = mix(amberMist, hazeSlate, smoothstep(0.08, 0.56, y));
  col = mix(col, deepIndigo, smoothstep(0.42, 1.0, y));

  // Distant fiery volumetric furnace glow in the canyon vanishing point
  vec2 vp = vec2(0.50, 0.44);
  float d = length((vUv - vp) * vec2(1.4, 1.0));
  col += vec3(1.0, 0.48, 0.12) * exp(-d * 3.1) * (0.68 + 0.12 * sin(uTime * 3.2));

  // Sweeping vertical holographic cyan/amber fabrication light curtains in haze
  float beam1 = exp(-pow((vUv.x - 0.34 - sin(uTime * 0.4) * 0.04) * 14.0, 2.0));
  float beam2 = exp(-pow((vUv.x - 0.66 + cos(uTime * 0.35) * 0.04) * 14.0, 2.0));
  col += vec3(0.18, 0.72, 0.96) * (beam1 + beam2) * smoothstep(0.05, 0.75, y) * 0.24;

  fragColor = vec4(col, 1.0);
}
`;

/**
 * Sculpted Chamfered Industrial Mega-Arch Rib (ExtrudeGeometry with real bevels — zero cube grid!)
 */
function createCyberMegaArchGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-6.2, 0);
  s.lineTo(-5.0, 0);
  s.lineTo(-4.3, 5.4);
  s.quadraticCurveTo(-2.8, 7.6, 0, 7.85);
  s.quadraticCurveTo(2.8, 7.6, 4.3, 5.4);
  s.lineTo(5.0, 0);
  s.lineTo(6.2, 0);
  s.lineTo(5.35, 6.2);
  s.quadraticCurveTo(3.4, 8.75, 0, 9.05);
  s.quadraticCurveTo(-3.4, 8.75, -5.35, 6.2);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.48,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geo.translate(0, 0, -0.24);
  return geo;
}

/**
 * S13: AI 引爆供给无限膨胀 (02:00 - 02:10)
 * Complete Cyberpunk Cinema Reconstruction:
 * Volumetric Amber-Indigo Hyper-Factory Cathedral Canyon with sculpted beveled mega-arches,
 * cylindrical fluted bioreactor spires, and 260 surging luminous amber/cyan autonomous light-drones.
 */
export function createS13SupplyExplosion(gfx: GfxKernel): CinemaScene {
  const scene = new THREE.Scene();
  scene.environment = gfx.envMap;

  const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 140);
  camera.filmGauge = 36;
  camera.setFocalLength(30);

  const skyMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: CYBER_HAZE_VERT,
    fragmentShader: CYBER_HAZE_FRAG,
    uniforms: { uTime: { value: 0 } },
    depthTest: false,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  scene.add(new THREE.AmbientLight('#1e293b', 0.45));
  const amberCore = new THREE.PointLight('#fb923c', 52, 52);
  amberCore.position.set(0, 4.2, -16);
  scene.add(amberCore);
  const cyanRim = new THREE.DirectionalLight('#38bdf8', 1.55);
  cyanRim.position.set(-9, 10, 6);
  scene.add(cyanRim);
  const orangeSide = new THREE.DirectionalLight('#f97316', 2.4);
  orangeSide.position.set(10, 6, -4);
  orangeSide.castShadow = true;
  orangeSide.shadow.mapSize.set(1024, 1024);
  scene.add(orangeSide);

  const maps = createBrushedMetalMaps(512);

  const darkTitaniumMat = new THREE.MeshStandardMaterial({
    color: '#111622',
    metalness: 0.9,
    roughness: 0.24,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
  });
  const amberNeonMat = new THREE.MeshBasicMaterial({ color: '#FB923C' });
  const cyanNeonMat = new THREE.MeshBasicMaterial({ color: '#38BDF8' });

  // Wet obsidian reflective canyon floor catching amber & cyan light trails
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 95),
    new THREE.MeshStandardMaterial({
      color: '#0B0E17',
      metalness: 0.86,
      roughness: 0.16,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -2.5, -24);
  floor.receiveShadow = true;
  scene.add(floor);

  // 10 Monumental Beveled Hyper-Factory Mega-Arches receding into sodium-vapor canyon fog
  const archGeo = createCyberMegaArchGeometry();
  const arches: THREE.Group[] = [];
  const archSpacing = 5.4;

  // Sculpted LatheGeometry cylindrical bioreactor / fabrication towers flanking each arch
  const siloGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.95, 0),
      new THREE.Vector2(0.95, 1.4),
      new THREE.Vector2(0.74, 1.75),
      new THREE.Vector2(0.74, 4.4),
      new THREE.Vector2(0.88, 4.8),
      new THREE.Vector2(0.55, 5.8),
      new THREE.Vector2(0.01, 6.2),
    ],
    20,
  );
  const ringGeo = new THREE.TorusGeometry(0.82, 0.045, 10, 32);
  ringGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < 10; i++) {
    const g = new THREE.Group();
    const archMesh = new THREE.Mesh(archGeo, darkTitaniumMat);
    g.add(archMesh);

    // Glowing inner cyber light strips along the sculpted arch shoulders
    const stripGeo = new THREE.BoxGeometry(0.12, 4.2, 0.14);
    const leftStrip = new THREE.Mesh(stripGeo, i % 2 === 0 ? amberNeonMat : cyanNeonMat);
    leftStrip.position.set(-4.65, 2.6, 0.26);
    leftStrip.rotation.z = -0.12;
    const rightStrip = new THREE.Mesh(stripGeo, i % 2 === 0 ? amberNeonMat : cyanNeonMat);
    rightStrip.position.set(4.65, 2.6, 0.26);
    rightStrip.rotation.z = 0.12;
    g.add(leftStrip, rightStrip);

    // Sculpted flanking cylindrical fabrication silos with glowing collar rings
    for (const side of [-1, 1]) {
      const silo = new THREE.Mesh(siloGeo, darkTitaniumMat);
      silo.position.set(side * 6.8, 0, -1.8);
      const r1 = new THREE.Mesh(ringGeo, amberNeonMat);
      r1.position.set(side * 6.8, 2.4, -1.8);
      const r2 = new THREE.Mesh(ringGeo, cyanNeonMat);
      r2.position.set(side * 6.8, 4.1, -1.8);
      g.add(silo, r1, r2);
    }

    g.position.set(0, -2.5, 4 - i * archSpacing);
    scene.add(g);
    arches.push(g);
  }

  // 180 Sleek Fine Luminous Laser Filaments surging cleanly down the central canyon corridor
  const streamCount = 180;
  const streakGeo = new THREE.CapsuleGeometry(0.015, 0.95, 4, 6);
  streakGeo.rotateX(Math.PI / 2);
  const streakMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.65 });
  const streams = new THREE.InstancedMesh(streakGeo, streakMat, streamCount);
  const cAmber = new THREE.Color('#FB923C');
  const cGold = new THREE.Color('#FDE047');
  const cCyan = new THREE.Color('#38BDF8');

  const streamData: Array<{ x: number; y: number; z0: number; speed: number; len: number }> = [];
  for (let i = 0; i < streamCount; i++) {
    const lane = (i % 10) - 4.5;
    const x = lane * 0.56 + Math.sin(i * 1.7) * 0.18;
    const y = -1.6 + ((i * 7) % 11) * 0.52;
    const z0 = (i * 1.97) % 52;
    const speed = 7.5 + (i % 7) * 2.2;
    const len = 0.6 + (i % 4) * 0.42;
    streamData.push({ x, y, z0, speed, len });
    streams.setColorAt(i, i % 5 === 0 ? cCyan : i % 3 === 0 ? cGold : cAmber);
  }
  if (streams.instanceColor) streams.instanceColor.needsUpdate = true;
  scene.add(streams);

  const dummy = new THREE.Object3D();

  return {
    id: 'S13',
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      skyMat.uniforms.uTime.value = t;
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();

      // Relentless low-angle cinematic flight down the Blade Runner hyper-factory canyon
      const rush = t * 4.2;
      const totalSpan = arches.length * archSpacing;
      arches.forEach((arch, idx) => {
        let z = 4 - idx * archSpacing + (rush % totalSpan);
        if (z > 8) z -= totalSpan;
        arch.position.z = z;
      });

      // Accelerating luminous autonomous supply torrent streaming past camera
      const surge = 1.0 + smoothstep(0.5, 6.5, t) * 1.6;
      for (let i = 0; i < streamCount; i++) {
        const s = streamData[i];
        const z = 8 - ((s.z0 + t * s.speed * surge) % 54);
        dummy.position.set(s.x, s.y + Math.sin(t * 2.2 + i) * 0.08, z);
        dummy.scale.set(1, 1, s.len * (0.8 + surge * 0.65));
        dummy.updateMatrix();
        streams.setMatrixAt(i, dummy.matrix);
      }
      streams.instanceMatrix.needsUpdate = true;

      camera.position.set(Math.sin(t * 0.45) * 0.55, 0.35 + Math.cos(t * 0.32) * 0.18, 7.6);
      camera.lookAt(0, 1.35, -22);

      g.renderer.render(scene, camera);

      if (t > 0.8) sfx.cueOnce('S13_1', 'slot_tick', 0, 0.85);
      if (t > 2.2) sfx.cueOnce('S13_2', 'slot_tick', 1, 0.9);
      if (t > 3.6) sfx.cueOnce('S13_3', 'slot_tick', 2, 0.95);
      if (t > 5.0) sfx.cueOnce('S13_4', 'pneumatic_thud', 3, 1.0);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S13_hdr',
          text: 'AI 正在引爆史无前例的「供给侧无限膨胀」',
          x: 960,
          y: 92,
          size: 54,
          font: 'F1',
          sculpt: 'bevel_crimson',
          color: '#FFFDF7',
        },
        t,
      );

      // Floating open high-impact numbers framed along the glowing canyon flanks (zero stiff UI boxes!)
      const stats = [
        { id: 'c1', label: '高技术制造', val: FACTS.supplyDemand.highTechMfgYoy, x: 310, y: 315, at: 0.9 },
        { id: 'c2', label: '数字产品制造', val: FACTS.supplyDemand.digitalProductYoy, x: 1610, y: 315, at: 2.0 },
        { id: 'c3', label: '工业机器人', val: FACTS.supplyDemand.industrialRobotYoy, x: 310, y: 695, at: 3.1 },
        { id: 'c4', label: '3D 打印设备', val: FACTS.supplyDemand.printer3dYoy, x: 1610, y: 695, at: 4.3 },
      ];

      stats.forEach((c, idx) => {
        const sp = evalSpringStep(Math.max(0, t - c.at), 'heavy');
        if (sp > 0.02) {
          overlay.drawBlock(
            {
              id: `S13_${c.id}_lbl`,
              text: c.label,
              x: c.x,
              y: c.y - 44,
              size: 28,
              font: 'F4',
              color: '#CBD5E1',
              alpha: clamp(sp * 1.3, 0, 1),
            },
            t,
          );
          overlay.drawBlock(
            {
              id: `S13_${c.id}_val`,
              text: c.val,
              x: c.x,
              y: c.y + 18,
              size: idx === 3 ? 72 : 58,
              font: 'F5',
              sculpt: idx === 3 ? 'bevel_gold' : 'bevel_cyan',
              alpha: clamp(sp * 1.4, 0, 1),
              scaleX: 0.82 + sp * 0.18,
              scaleY: 0.82 + sp * 0.18,
            },
            t,
          );
        }
      });

      const bot = smoothstep(5.8, 6.5, t);
      if (bot > 0.02) {
        overlay.drawBlock(
          {
            id: 'S13_bot',
            text: '当机器与算法把产能推向极限，谁来消化天量供给？',
            x: 960,
            y: 890,
            size: 40,
            font: 'F3',
            color: '#FFF7ED',
            badgeFill: 'rgba(10, 14, 26, 0.56)',
            badgeBorder: '#FB923C',
            alpha: bot,
          },
          t,
        );
      }
    },
    dispose() {
      maps.dispose();
      disposeObject3D(scene);
    },
  };
}
