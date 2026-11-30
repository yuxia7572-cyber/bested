import * as THREE from 'three';
import { clamp, easeInOutQuint, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { createSunlitDeskRig } from '../kits/propBuilder';
import { syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

export function createS01SunlitDesk(gfx: GfxKernel): CinemaScene {
  const roomEnv = gfx.createGradientEnvMap(
    '#FFF3D6',
    '#E8C48B',
    '#4A301A',
    new THREE.Vector3(-0.36, 0.52, -0.77),
    '#FFF2CE',
    1.25,
  );
  const rig = createSunlitDeskRig(roomEnv, gfx.isSoftwareGl);
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 45);
  camera.filmGauge = 36;
  camera.setFocalLength(50);

  return {
    id: 'S01',
    getCameraRange: () => ({ near: 0.1, far: 45 }),
    getPortalQuad: () => rig.getBlueprintQuad(camera),
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(rig.scene, profile);
      rig.bakeHeightMap(g.renderer);
      camera.aspect = width / Math.max(1, height);

      // 0.0-5.4s: warm intimate low-angle sweep across the sunlit oak study room & desk
      // 5.4-8.0s: accelerating dive straight into the glowing central A4 blueprint -> projective portal into S02
      const glide = clamp(t / 5.4, 0, 1);
      const dive = easeInOutQuint(clamp((t - 5.4) / 2.6, 0, 1));

      camera.position.set(
        THREE.MathUtils.lerp(-0.85, 0.08, glide) * (1 - dive * 0.88),
        THREE.MathUtils.lerp(1.42, 1.32, glide) * (1 - dive * 0.78) + dive * 0.28,
        THREE.MathUtils.lerp(3.15, 2.05, glide) * (1 - dive * 0.88) + dive * 0.22,
      );
      camera.lookAt(
        THREE.MathUtils.lerp(-0.18, 0.08, glide),
        THREE.MathUtils.lerp(0.45, 0.08, Math.max(glide * 0.7, dive)),
        THREE.MathUtils.lerp(-0.45, 0.02, Math.max(glide * 0.7, dive)),
      );
      camera.fov = THREE.MathUtils.lerp(39.6, 26, dive);
      camera.updateProjectionMatrix();

      rig.update(t, camera.position);
      g.renderer.render(rig.scene, camera);

      if (t > 0.3) sfx.cueOnce('S01_wood', 'wood_click', 0, 0.75);
      if (t > 2.4) sfx.cueOnce('S01_paper1', 'paper_crisp', 0, 0.8);
      if (t > 4.2) sfx.cueOnce('S01_paper2', 'paper_crisp', 2, 0.7);
      if (t > 5.8) sfx.cueOnce('S01_dive', 'air_whoosh', 1, 0.9);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      const fadeOut = 1 - smoothstep(5.6, 6.8, t);
      if (fadeOut <= 0.01) return;

      const p1 = smoothstep(1.3, 2.0, t);
      if (p1 > 0.01) {
        overlay.drawBlock(
          {
            id: 'S01_year',
            text: '2026',
            x: 960,
            y: 225,
            size: 112,
            font: 'F1',
            sculpt: 'bevel_gold',
            motion: 'boil',
            motionIntensity: 0.75,
            alpha: p1 * fadeOut,
            blur: (1 - p1) * 14,
            sweep: (t * 0.45) % 1.3,
          },
          t,
        );
      }

      const p2 = smoothstep(2.3, 3.0, t);
      if (p2 > 0.01) {
        overlay.drawBlock(
          {
            id: 'S01_thesis',
            text: '大健康产业的旧周期结束了',
            x: 960,
            y: 400,
            size: 68,
            font: 'F3',
            color: '#1A1714',
            sculpt: 'ink_press',
            motion: 'boil',
            motionIntensity: 0.85,
            badgeFill: 'rgba(247, 243, 234, 0.94)',
            badgeBorder: 'rgba(212, 154, 52, 0.65)',
            alpha: p2 * fadeOut,
            blur: (1 - p2) * 12,
          },
          t,
        );
      }

      const p3 = smoothstep(3.5, 4.25, t);
      if (p3 > 0.01) {
        overlay.drawBlock(
          {
            id: 'S01_question',
            text: '未来十年，你凭什么穿越变局？',
            x: 960,
            y: 565,
            size: 56,
            font: 'F2',
            color: '#FFFDF8',
            sculpt: 'sticker_poster',
            emblem: 'spark',
            emblemSide: 'left',
            emblemColor: '#F5CE74',
            motion: 'boil',
            motionIntensity: 0.7,
            alpha: p3 * fadeOut,
            blur: (1 - p3) * 14,
          },
          t,
        );
      }
    },
    dispose() {
      rig.dispose();
      roomEnv.dispose();
    },
  };
}
