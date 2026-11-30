import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

/**
 * S16: 千亿 BD 海啸 · 3D 机械航班翻牌与越洋航线 (02:30 - 02:40)
 * Architectural obsidian-slate airport departure hall (#16181D) featuring a real 3D rotating
 * Solari split-flap display rig + transoceanic golden Bezier deal arcs launching from Shanghai
 * to Boston, Basel, London, Tokyo, and Singapore.
 */
export function createS16GlobalBdTsunami(gfx: GfxKernel): CinemaScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#16181d');
  scene.environment = gfx.envMap;

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100);
  camera.position.set(0, 1.4, 11.5);

  scene.add(new THREE.AmbientLight('#94a3b8', 0.9));
  const key = new THREE.DirectionalLight('#fef3c7', 2.4);
  key.position.set(5, 9, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  scene.add(key);

  // 1. Curved transoceanic night-map arc grid beneath the Solari board
  const mapGroup = new THREE.Group();
  mapGroup.position.set(0, -1.75, -1.0);
  scene.add(mapGroup);

  const gridPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 8, 24, 12),
    new THREE.MeshBasicMaterial({ color: '#1e293b', wireframe: true, transparent: true, opacity: 0.45 }),
  );
  gridPlane.rotation.x = -Math.PI * 0.42;
  mapGroup.add(gridPlane);

  const origin = new THREE.Vector3(-0.6, 0.0, 0.2); // Shanghai
  const dests = [
    new THREE.Vector3(5.8, 0.1, -1.8), // Boston / US East
    new THREE.Vector3(4.6, 0.1, 0.8),  // San Francisco
    new THREE.Vector3(-5.2, 0.1, -1.5), // Basel / Europe
    new THREE.Vector3(-4.2, 0.1, 0.4),  // London
    new THREE.Vector3(2.2, 0.1, -0.6),  // Tokyo
    new THREE.Vector3(-1.4, 0.1, 2.2),  // Singapore
  ];

  const routes: Array<{ geo: THREE.TubeGeometry; idx: number }> = [];
  dests.forEach((dst, i) => {
    const mid = origin.clone().lerp(dst, 0.5);
    mid.y += 1.65 + (i % 3) * 0.45;
    const curve = new THREE.QuadraticBezierCurve3(origin, mid, dst);
    const geo = new THREE.TubeGeometry(curve, 44, 0.045, 8, false);
    const mat = new THREE.MeshBasicMaterial({
      color: i < 2 ? '#fde047' : '#38bdf8',
      transparent: true,
      opacity: 0.92,
    });
    mapGroup.add(new THREE.Mesh(geo, mat));
    routes.push({ geo, idx: i });

    const pin = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#fde047' }),
    );
    pin.position.copy(dst);
    mapGroup.add(pin);
  });

  // 2. Real 3D Solari Split-Flap Mechanical Modules (12 tiles flipping in rapid succession)
  const flapGroup = new THREE.Group();
  flapGroup.position.set(0, 1.15, 0.8);
  scene.add(flapGroup);

  const flapDigits = ['$', '1', ',', '3', '5', '6', '.', '6', 'B', ' ', 'U', 'S'];
  const flaps: Array<{ pivot: THREE.Group; idx: number }> = [];

  flapDigits.forEach((ch, idx) => {
    const x = (idx - (flapDigits.length - 1) * 0.5) * 0.86;
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, 1.24, 0.22),
      new THREE.MeshStandardMaterial({ color: '#0b0d11', metalness: 0.65, roughness: 0.32 }),
    );
    housing.position.set(x, 0, -0.06);
    housing.castShadow = true;
    housing.receiveShadow = true;
    flapGroup.add(housing);

    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = 160;
    tileCanvas.height = 240;
    const ctx = tileCanvas.getContext('2d')!;
    ctx.fillStyle = '#14171f';
    ctx.fillRect(0, 0, 160, 240);
    ctx.strokeStyle = '#2d3340';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 152, 232);
    ctx.fillStyle = idx < 9 ? '#fde047' : '#38bdf8';
    ctx.font = "700 132px 'JetBrains Mono', monospace";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, 80, 124);
    // Split-flap horizontal hinge gap
    ctx.fillStyle = '#090b0f';
    ctx.fillRect(0, 117, 160, 6);

    const tex = new THREE.CanvasTexture(tileCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const pivot = new THREE.Group();
    pivot.position.set(x, 0, 0.08);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 1.16),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.25 }),
    );
    pivot.add(face);
    flapGroup.add(pivot);
    flaps.push({ pivot, idx });
  });

  return {
    id: 'S16',
    render({ t, width, height, profile, sfx, gfx }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();

      // Mechanical Solari flap flip sequence (0.4s -> 3.4s)
      flaps.forEach(({ pivot, idx }) => {
        const at = 0.4 + idx * 0.16;
        const local = Math.max(0, t - at);
        if (local < 0.85) {
          // Rapid clacking multi-flip rotation settling into final character
          const flips = Math.floor((1 - local / 0.85) * 4);
          const rem = ((local * 9.0) % 1) * Math.PI;
          pivot.rotation.x = flips > 0 ? -rem : -Math.max(0, (0.85 - local) * 3.5);
        } else {
          pivot.rotation.x = 0;
        }
      });

      // Transoceanic BD arcs launch cleanly across the globe
      routes.forEach(({ geo, idx }) => {
        const p = smoothstep(2.2 + idx * 0.32, 4.4 + idx * 0.32, t);
        geo.setDrawRange(0, Math.floor(p * (geo.index?.count ?? 0)));
      });

      camera.position.set(Math.sin(t * 0.25) * 1.1, 1.35 + Math.cos(t * 0.3) * 0.2, 11.4 - smoothstep(0.5, 9.0, t) * 1.6);
      camera.lookAt(0, 0.1, 0);

      gfx.renderer.render(scene, camera);

      if (t > 0.45) sfx.cueOnce('S16_f1', 'paper_flip', 0, 0.9);
      if (t > 1.2) sfx.cueOnce('S16_f2', 'slot_tick', 1, 0.85);
      if (t > 2.2) sfx.cueOnce('S16_arc', 'whoosh', 2, 0.9);
      if (t > 4.6) sfx.cueOnce('S16_lock', 'crystal_ping', 3, 0.95);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S16_hdr',
          text: '中国生物医药千亿 BD 出海海啸 · DEPARTURES',
          x: 960,
          y: 96,
          size: 46,
          font: 'F1',
          color: '#FDE047',
          badgeFill: 'rgba(11, 13, 17, 0.88)',
          badgeBorder: 'rgba(253, 224, 71, 0.5)',
        },
        t,
      );

      const sp = evalSpringStep(Math.max(0, t - 2.4), 'precision');
      if (sp > 0.02) {
        overlay.drawBlock(
          {
            id: 'S16_2025',
            text: `2025 交易总额 ${FACTS.globalMarket.bd2025Total} · 对美许可达 ${FACTS.globalMarket.bdUsMultiple}`,
            x: 960,
            y: 590,
            size: 46,
            font: 'F2',
            sculpt: 'bevel_gold',
            alpha: clamp(sp * 1.4, 0, 1),
          },
          t,
        );
      }

      const badges = [
        { id: 'b1', text: `2026 H1 势头 ${FACTS.globalMarket.bd2026H1Total}`, x: 375, at: 4.2 },
        { id: 'b2', text: `全球前十交易中国占 ${FACTS.globalMarket.globalTop10ChinaSeats}`, x: 960, at: 5.1 },
        { id: 'b3', text: `2026 Q3 医疗器械出口 ${FACTS.globalMarket.medtechExport2026Q3}`, x: 1545, at: 6.0 },
      ];
      badges.forEach((b) => {
        const a = smoothstep(b.at, b.at + 0.5, t);
        if (a > 0.02) {
          overlay.drawBlock(
            {
              id: `S16_${b.id}`,
              text: b.text,
              x: b.x,
              y: 925,
              size: 31,
              font: 'F5',
              color: '#F8FAFC',
              badgeFill: 'rgba(15, 23, 42, 0.9)',
              badgeBorder: '#38BDF8',
              alpha: a,
            },
            t,
          );
        }
      });
    },
    dispose() {
      disposeObject3D(scene);
    },
  };
}
