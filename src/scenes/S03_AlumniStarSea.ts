import * as THREE from 'three';
import { smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { createAlumniStarSeaRig } from '../kits/alumniCardRig';
import type { CinemaScene, SceneUpdateParams } from './sceneContext';

export function createS03AlumniStarSea(gfx: GfxKernel): CinemaScene {
  const rig = createAlumniStarSeaRig(gfx.envMap);
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 240);

  return {
    id: 'S03',
    render({ t, width, height, sfx, gfx: g }: SceneUpdateParams) {
      camera.aspect = width / Math.max(1, height);
      rig.update(t, camera, height);
      g.renderer.render(rig.scene, camera);

      if (t > 0.3) sfx.cueOnce('S03_dean', 'wood_click', 0, 0.85);
      if (t > 2.2) sfx.cueOnce('S03_card1', 'slot_tick', 0, 0.75);
      if (t > 3.6) sfx.cueOnce('S03_card2', 'slot_tick', 1, 0.8);
      if (t > 5.0) sfx.cueOnce('S03_card3', 'slot_tick', 2, 0.85);
      if (t > 6.4) sfx.cueOnce('S03_zoom', 'air_whoosh', 0, 0.95);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      // Phase 1 (0.4 - 4.2s): Dean & Flagship Benchmark caption
      const p1 = smoothstep(0.4, 1.0, t) * (1 - smoothstep(3.8, 4.5, t));
      if (p1 > 0.01) {
        overlay.drawBlock(
          {
            id: 'S03_header',
            text: `杰出校友名录 · ${FACTS.scale.benchmarkEnterprises} 家标杆药械企业`,
            x: 960,
            y: 120,
            size: 46,
            font: 'F3',
            sculpt: 'bevel_gold',
            alpha: p1,
            blur: (1 - p1) * 14,
          },
          t,
        );
      }

      // Phase 2 (4.6 - 8.6s): Mid-field scale escalation
      const p2 = smoothstep(4.5, 5.2, t) * (1 - smoothstep(8.2, 8.9, t));
      if (p2 > 0.01) {
        overlay.drawBlock(
          {
            id: 'S03_mid',
            text: `${FACTS.scale.listedExecs} 上市公司高管  ×  医药 / 器械 EMBA 掌舵者`,
            x: 960,
            y: 920,
            size: 44,
            font: 'F4',
            color: '#F8F5EE',
            badgeFill: 'rgba(8, 17, 31, 0.88)',
            badgeBorder: 'rgba(216, 168, 82, 0.75)',
            alpha: p2,
            blur: (1 - p2) * 10,
          },
          t,
        );
      }

      // Phase 3 (8.8 - 12.0s): Star Sea Climax Lockup with 28-tap optical focus-pull
      const p3 = smoothstep(8.7, 9.6, t);
      if (p3 > 0.01) {
        overlay.drawBlock(
          {
            id: 'S03_climax_top',
            text: '叫得出名字的领袖是高度',
            x: 960,
            y: 430,
            size: 62,
            font: 'F3',
            color: '#F8F5EE',
            alpha: p3,
            blur: (1 - p3) * 18,
          },
          t,
        );
        overlay.drawBlock(
          {
            id: 'S03_climax_bot',
            text: `${FACTS.scale.alumniCount} 产业同窗是厚度`,
            x: 960,
            y: 555,
            size: 86,
            font: 'F1',
            sculpt: 'bevel_gold',
            emblem: 'spark',
            emblemColor: '#F5CE74',
            alpha: p3,
            blur: (1 - p3) * 18,
            sweep: (t - 8.7) * 0.45,
          },
          t,
        );
      }
    },
    dispose() {
      rig.dispose();
    },
  };
}
