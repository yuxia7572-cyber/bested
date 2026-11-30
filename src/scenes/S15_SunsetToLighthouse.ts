import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { DualSkyHorizonPass } from '../kits/dualSkyHorizon';
import { disposeObject3D, type CinemaScene, type SceneUpdateParams } from './sceneContext';

/**
 * S15: 血红残阳 → 0.5s 绝对黑暗 → 上海灯塔破晓 (02:20 - 02:30)
 * 2.39:1 Ultra-Wide Anamorphic Scope powered by DualSkyHorizonPass (Mode 0) with true
 * previous-camera world-space motion-vector TAA, 3D coastal cliffs, brushed mirror ocean waves,
 * and a piercing pure-white Shanghai Lighthouse volumetric beam sweeping across the dark sea.
 */
export function createS15SunsetToLighthouse(gfx: GfxKernel): CinemaScene {
  const horizonPass = new DualSkyHorizonPass(gfx.isSoftwareGl);

  const blitScene = new THREE.Scene();
  const blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blitMat = new THREE.MeshBasicMaterial({ map: null, depthTest: false, depthWrite: false });
  const blitQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blitMat);
  blitScene.add(blitQuad);

  const ro = new THREE.Vector3();
  const target = new THREE.Vector3();

  return {
    id: 'S15',
    render({ t, globalSec, width, height, sfx, gfx }: SceneUpdateParams) {
      // Sweeping anamorphic ocean camera tracking from burning sunset west toward Shanghai lighthouse east
      const sweep = smoothstep(0.0, 9.5, t);
      ro.set(-0.9 + sweep * 2.1, 2.35 - sweep * 0.45, 7.2 - sweep * 2.4);
      target.set(sweep * 1.4, 0.55 + smoothstep(4.5, 7.5, t) * 0.45, -14.0);

      const tex = horizonPass.render(gfx.renderer, 0, t, globalSec, ro, target, 46, width, height);
      blitMat.map = tex;
      gfx.renderer.render(blitScene, blitCam);

      if (t > 0.4) sfx.cueOnce('S15_wind', 'whoosh', 0, 0.75);
      if (t > 4.6) sfx.cueOnce('S15_dark', 'pneumatic_thud', 1, 0.9);
      if (t > 5.35) sfx.cueOnce('S15_beam', 'crystal_ping', 2, 1.0);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      // Phase 1: Burning Crimson Sunset — Domestic ceiling (0.4 - 4.3s)
      const p1 = smoothstep(0.4, 1.0, t) * (1 - smoothstep(4.0, 4.5, t));
      if (p1 > 0.02) {
        overlay.drawBlock(
          {
            id: 'S15_dom',
            text: `困守单一存量市场 · 仅占全球 ${FACTS.globalMarket.domesticShare}`,
            x: 960,
            y: 350,
            size: 56,
            font: 'F3',
            color: '#FEE2E2',
            badgeFill: 'rgba(20, 8, 8, 0.72)',
            badgeBorder: 'rgba(239, 68, 68, 0.55)',
            alpha: p1,
          },
          t,
        );
      }

      // Phase 2: 4.5s - 5.2s Absolute Dark Ocean Beat (silence & suspense!)

      // Phase 3: Shanghai Lighthouse Beam Ignites — Global 85%–92% Blue Ocean (5.3 - 9.8s)
      const sp = evalSpringStep(Math.max(0, t - 5.35), 'snappy');
      if (sp > 0.02) {
        overlay.drawBlock(
          {
            id: 'S15_global',
            text: `出海，是面向全球 ${FACTS.globalMarket.globalShare} 的星辰大海`,
            x: 960,
            y: 445,
            size: 66,
            font: 'F1',
            sculpt: 'bevel_gold',
            emblem: 'globe',
            emblemColor: '#FEF08A',
            alpha: clamp(sp * 1.35, 0, 1),
            scaleX: 0.85 + sp * 0.15,
            scaleY: 0.85 + sp * 0.15,
            blur: (1 - clamp(sp, 0, 1)) * 12,
          },
          t,
        );
      }

      const sub = smoothstep(6.6, 7.2, t);
      if (sub > 0.02) {
        overlay.drawBlock(
          {
            id: 'S15_markets',
            text: `全球处方药 ${FACTS.globalMarket.globalRxMarket}  ×  全球医疗器械 ${FACTS.globalMarket.globalMedtechMarket}`,
            x: 960,
            y: 660,
            size: 36,
            font: 'F5',
            color: '#F8FAFC',
            badgeFill: 'rgba(6, 15, 28, 0.78)',
            badgeBorder: 'rgba(250, 204, 21, 0.5)',
            alpha: sub,
          },
          t,
        );
      }
    },
    dispose() {
      horizonPass.dispose();
      disposeObject3D(blitScene);
    },
  };
}
