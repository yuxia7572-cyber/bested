import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS, PROVINCIAL_CHAPTERS } from '../data/facts';
import { createBrushedMetalMaps } from '../kits/pbrMaterials';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

/**
 * S07: 手撕信息孤岛 → 52,000 点夜网 (01:00 - 01:10)
 * Narrative-aligned upgrade: honors warm offline reunions ("AI 提前整理需求 · 让线下重逢更同频")
 * while tearing apart fragmented information silos into a 52,000-point luminous night network
 * and a multi-part sculpted Shanghai Beacon Monument with 24 golden geodesic arcs!
 */
export function createS07DigitalTransformation(gfx: GfxKernel): CinemaScene {
  const nightEnv = gfx.createGradientEnvMap(
    '#0C1E3C',
    '#071326',
    '#030710',
    new THREE.Vector3(0.3, 0.6, 0.7),
    '#7DD3FC',
    1.1,
  );

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#060d1a');
  scene.environment = nightEnv;

  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 140);
  camera.position.set(0, 1.8, 12.5);

  scene.add(new THREE.HemisphereLight('#38bdf8', '#060d1a', 0.8));
  const key = new THREE.DirectionalLight('#fef08a', 2.2);
  key.position.set(6, 10, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  scene.add(key);

  const root = new THREE.Group();
  scene.add(root);

  const metalMaps = createBrushedMetalMaps(512);

  // 1. 52,000-point night-grid constellation (14,000 on Software GL, 52,000 on HW GPU)
  const ptCount = gfx.isSoftwareGl ? 14000 : 52000;
  const positions = new Float32Array(ptCount * 3);
  const colors = new Float32Array(ptCount * 3);
  const phases = new Float32Array(ptCount);
  const sizes = new Float32Array(ptCount);

  const cDeep = new THREE.Color('#1d4ed8');
  const cCyan = new THREE.Color('#38bdf8');
  const cGold = new THREE.Color('#f5c84c');
  const tmp = new THREE.Color();

  for (let i = 0; i < ptCount; i++) {
    const s1 = Math.sin(i * 12.9898) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const s2 = Math.sin(i * 78.233 + 1.3) * 43758.5453;
    const r2 = s2 - Math.floor(s2);
    const s3 = Math.sin(i * 39.425 + 4.7) * 43758.5453;
    const r3 = s3 - Math.floor(s3);

    let x: number;
    let y: number;
    let z: number;

    if (i < ptCount * 0.62) {
      const phi = (r1 - 0.5) * Math.PI * 0.72;
      const theta = (r2 - 0.5) * Math.PI * 1.15;
      const rad = 6.2 + (r3 - 0.5) * 0.18;
      x = rad * Math.cos(phi) * Math.sin(theta);
      y = rad * Math.sin(phi) * 0.88 - 0.35;
      z = rad * Math.cos(phi) * Math.cos(theta) - 5.2;
    } else {
      const hub = PROVINCIAL_CHAPTERS[i % PROVINCIAL_CHAPTERS.length];
      const spread = 'hub' in hub && hub.hub ? 0.85 : 0.42;
      const ang = r1 * Math.PI * 2;
      const dist = Math.pow(r2, 1.7) * spread;
      const hx = (hub.x - 0.5) * 9.8;
      const hy = (0.5 - hub.y) * 5.6;
      x = hx + Math.cos(ang) * dist;
      y = hy + Math.sin(ang) * dist;
      z = 1.0 - (x * x + y * y) * 0.045 + (r3 - 0.5) * 0.3;
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const isGold = r3 > 0.84;
    tmp.copy(isGold ? cGold : r2 > 0.48 ? cCyan : cDeep);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
    phases[i] = r1 * Math.PI * 2;
    sizes[i] = isGold ? 1.55 + r2 * 1.4 : 0.75 + r1 * 0.9;
  }

  const ptsGeo = new THREE.BufferGeometry();
  ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  ptsGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  ptsGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  ptsGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const ptsMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      uniform float uReveal;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float wave = sin(length(p.xy) * 1.4 - uTime * 3.2 + aPhase) * 0.08;
        p.z += wave;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(1.5, -mv.z);
        gl_PointSize = clamp((aSize * 28.0) / dist, 1.2, 8.5);
        float pulse = 0.65 + 0.35 * sin(uTime * 3.0 + aPhase);
        vColor = aColor * (1.15 + 0.45 * pulse);
        vAlpha = uReveal * (0.55 + 0.45 * pulse);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c);
        if (r > 0.5) discard;
        float core = exp(-r * r * 18.0);
        gl_FragColor = vec4(vColor * core, core * vAlpha);
      }
    `,
  });
  const nightCloud = new THREE.Points(ptsGeo, ptsMat);
  root.add(nightCloud);

  // 2. 24 Golden Geodesic Fiber Arcs converging on Shanghai Hub (0, 0, 1.05)
  const shanghaiPos = new THREE.Vector3(0, 0, 1.05);
  const arcMeshes: Array<{ mesh: THREE.Mesh; mat: THREE.ShaderMaterial; idx: number }> = [];
  PROVINCIAL_CHAPTERS.forEach((ch, idx) => {
    if ('hub' in ch && ch.hub) return;
    const sx = (ch.x - 0.5) * 9.8;
    const sy = (0.5 - ch.y) * 5.6;
    const sz = 1.0 - (sx * sx + sy * sy) * 0.045;
    const start = new THREE.Vector3(sx, sy, sz);
    const mid = start.clone().lerp(shanghaiPos, 0.5);
    mid.z += 1.45 + (idx % 4) * 0.25;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, shanghaiPos);
    const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.017, 6, false);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: 0 },
        uSeed: { value: idx * 0.37 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uReveal;
        uniform float uSeed;
        varying vec2 vUv;
        void main() {
          float head = smoothstep(uReveal + 0.02, uReveal - 0.08, vUv.x);
          float packet = exp(-pow(fract(vUv.x - uTime * 0.65 + uSeed) - 0.5, 2.0) * 65.0);
          vec3 col = mix(vec3(0.22, 0.72, 1.0), vec3(1.0, 0.84, 0.32), packet);
          float alpha = head * (0.28 + packet * 0.95);
          gl_FragColor = vec4(col * (1.2 + packet * 1.4), alpha);
        }
      `,
    });
    const mesh = new THREE.Mesh(tubeGeo, mat);
    root.add(mesh);
    arcMeshes.push({ mesh, mat, idx });
  });

  // 3. Sculpted Multi-Part Shanghai Beacon Monument (octagonal brass base + crystal spire + orbital rings)
  const beaconGroup = new THREE.Group();
  beaconGroup.position.copy(shanghaiPos);
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#F5C84C',
    emissive: '#B45309',
    emissiveIntensity: 0.45,
    metalness: 0.92,
    roughness: 0.18,
    normalMap: metalMaps.normalMap,
  });
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.12, 8), goldMat);
  basePlate.rotation.x = Math.PI / 2;
  const crystalCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), goldMat);
  crystalCore.scale.set(0.85, 0.85, 1.85);
  crystalCore.position.z = 0.14;
  beaconGroup.add(basePlate, crystalCore);

  const pulseRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.018, 10, 48),
      new THREE.MeshBasicMaterial({
        color: i === 0 ? '#fde047' : '#38bdf8',
        transparent: true,
        opacity: 0.78,
      }),
    );
    beaconGroup.add(ring);
    pulseRings.push(ring);
  }
  root.add(beaconGroup);

  // 4. Information-Silo Paper Dossier tearing apart cleanly at t = 0.85s -> 2.2s
  const ripGroup = new THREE.Group();
  ripGroup.position.set(0, 0, 5.2);
  const paperTex = (() => {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 420;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#efe7d6';
    ctx.fillRect(0, 0, 768, 420);
    ctx.strokeStyle = '#9b8b72';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 720, 372);
    ctx.fillStyle = '#3b3328';
    ctx.font = "700 40px 'Noto Serif SC', serif";
    ctx.textAlign = 'center';
    ctx.fillText('传统离线信息孤岛 · 1999–2024', 384, 172);
    ctx.font = "500 25px 'Noto Sans SC', sans-serif";
    ctx.fillStyle = '#6d604d';
    ctx.fillText('静态名片沉底 / 需求检索碎片化 / 跨省协同难触达', 384, 244);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();

  const leftHalfGeo = new THREE.BoxGeometry(3.2, 3.4, 0.04, 8, 8, 1);
  const uvL = leftHalfGeo.attributes.uv;
  for (let i = 0; i < uvL.count; i++) uvL.setX(i, uvL.getX(i) * 0.5);
  const rightHalfGeo = new THREE.BoxGeometry(3.2, 3.4, 0.04, 8, 8, 1);
  const uvR = rightHalfGeo.attributes.uv;
  for (let i = 0; i < uvR.count; i++) uvR.setX(i, 0.5 + uvR.getX(i) * 0.5);

  const paperMatL = new THREE.MeshStandardMaterial({ map: paperTex, transparent: true, roughness: 0.72 });
  const paperMatR = new THREE.MeshStandardMaterial({ map: paperTex, transparent: true, roughness: 0.72 });
  const leftCard = new THREE.Mesh(leftHalfGeo, paperMatL);
  const rightCard = new THREE.Mesh(rightHalfGeo, paperMatR);
  leftCard.position.x = -1.6;
  rightCard.position.x = 1.6;
  leftCard.castShadow = true;
  rightCard.castShadow = true;
  ripGroup.add(leftCard, rightCard);
  scene.add(ripGroup);

  return {
    id: 'S07',
    getCameraRange: () => ({ near: 0.1, far: 140 }),
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();

      const ripP = smoothstep(0.85, 2.2, t);
      if (ripP < 0.99) {
        ripGroup.visible = true;
        leftCard.position.set(-1.6 - ripP * 5.8, -ripP * 0.8, ripP * 1.4);
        leftCard.rotation.set(ripP * 0.25, ripP * 0.55, ripP * 0.35);
        rightCard.position.set(1.6 + ripP * 5.8, -ripP * 0.5, ripP * 1.1);
        rightCard.rotation.set(-ripP * 0.2, -ripP * 0.55, -ripP * 0.35);
        const fade = 1 - smoothstep(1.6, 2.15, t);
        paperMatL.opacity = fade;
        paperMatR.opacity = fade;
      } else {
        ripGroup.visible = false;
      }

      const netReveal = smoothstep(1.1, 2.55, t);
      ptsMat.uniforms.uTime.value = t;
      ptsMat.uniforms.uReveal.value = netReveal;

      arcMeshes.forEach(({ mat, idx }) => {
        mat.uniforms.uTime.value = t;
        mat.uniforms.uReveal.value = smoothstep(1.95 + idx * 0.05, 3.55 + idx * 0.05, t);
      });

      crystalCore.rotation.z = t * 1.1;
      pulseRings.forEach((ring, i) => {
        const phase = (t * 0.85 + i * 0.33) % 1;
        const s = 1 + phase * 6.5;
        ring.scale.set(s, s, 1);
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.72 * netReveal;
      });

      const orbit = smoothstep(0.0, profile.durationSec, t);
      camera.position.set(Math.sin(orbit * 0.85) * 3.2, 1.75 - orbit * 1.25, 11.6 - orbit * 3.0);
      camera.lookAt(0, -0.1, 0.5);
      root.rotation.y = Math.sin(t * 0.22) * 0.14;

      g.renderer.render(scene, camera);

      if (t > 0.9) sfx.cueOnce('S07_rip', 'paper_tear', 0, 1.0);
      if (t > 2.2) sfx.cueOnce('S07_net', 'whoosh', 1, 0.85);
      if (t > 4.2) sfx.cueOnce('S07_lock', 'crystal_ping', 2, 0.9);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      // Phase 1: Tear away info silos (positive, respectful framing!)
      const oldA = 1 - smoothstep(1.0, 1.5, t);
      if (oldA > 0.02) {
        overlay.drawBlock(
          {
            id: 'S07_old',
            text: '手撕信息孤岛 · 让每一份校友资源被实时看见',
            x: 960,
            y: 160,
            size: 44,
            font: 'F3',
            color: '#F1F5F9',
            alpha: oldA,
          },
          t,
        );
      }

      // Phase 2: Main Digital Platform Revolution Headline
      const sp = evalSpringStep(Math.max(0, t - 2.25), 'snappy');
      if (sp > 0.02) {
        overlay.drawBlock(
          {
            id: 'S07_title',
            text: '上海商帅 · 平台数字化升级',
            x: 960,
            y: 118,
            size: 70,
            font: 'F1',
            sculpt: 'bevel_cyan',
            color: '#E0F2FE',
            alpha: clamp(sp * 1.3, 0, 1),
            scaleX: 0.85 + sp * 0.15,
            scaleY: 0.85 + sp * 0.15,
            blur: (1 - clamp(sp, 0, 1)) * 12,
          },
          t,
        );
      }

      const sub = smoothstep(2.9, 3.5, t);
      if (sub > 0.02) {
        overlay.drawBlock(
          {
            id: 'S07_sub',
            text: 'AI 提前整理需求 · 让每一次线下重逢更同频',
            x: 960,
            y: 205,
            size: 34,
            font: 'F3',
            color: '#FEF08A',
            badgeFill: 'rgba(6, 13, 26, 0.65)',
            badgeBorder: 'rgba(250, 204, 21, 0.45)',
            alpha: sub,
          },
          t,
        );
      }

      // Phase 3: Quantitative Network Metrics
      const m1 = smoothstep(4.0, 4.5, t);
      if (m1 > 0.02) {
        overlay.drawBlock(
          {
            id: 'S07_metric1',
            text: `${FACTS.scale.alumniCount} 实名校友资产实时在线`,
            x: 470,
            y: 910,
            size: 36,
            font: 'F2',
            sculpt: 'bevel_gold',
            emblem: 'globe',
            emblemColor: '#FDE047',
            badgeFill: 'rgba(6, 13, 26, 0.82)',
            badgeBorder: 'rgba(56, 189, 248, 0.5)',
            alpha: m1,
          },
          t,
        );
      }
      const m2 = smoothstep(5.1, 5.6, t);
      if (m2 > 0.02) {
        overlay.drawBlock(
          {
            id: 'S07_metric2',
            text: `${FACTS.scale.provincialChapters} 省市分会 × 52,000 实时算力节点`,
            x: 1440,
            y: 910,
            size: 34,
            font: 'F5',
            color: '#7DD3FC',
            badgeFill: 'rgba(6, 13, 26, 0.84)',
            badgeBorder: 'rgba(250, 204, 21, 0.5)',
            alpha: m2,
          },
          t,
        );
      }
    },
    dispose() {
      metalMaps.dispose();
      nightEnv.dispose();
      disposeObject3D(scene);
    },
  };
}
