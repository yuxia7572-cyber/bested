import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { createAgentSwarmRig } from '../kits/livingAtlas';
import type { CinemaScene, SceneUpdateParams } from './sceneContext';

/**
 * S20: AI Agent 群脑分食卷宗山 (03:10 - 03:22, 12s Hero Spectacle)
 * Powered by refactored livingAtlas.ts:
 * - 9,200+ instanced 3-channel RGB time-multiplexed Living Pharma/Clinical Document Sheets
 * - True Conjugate Planar Mirror Reflection Water across y = 0
 * - 36 AI Agent Swarm nodes carving through the document mountain into a glowing Decision Core
 * - 36 unique Voronoi-extruded obsidian monolith shards exploding outward
 */
export function createS20AgentSwarmMountain(gfx: GfxKernel): CinemaScene {
  const rig = createAgentSwarmRig(gfx.envMap, gfx.isSoftwareGl);
  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 140);
  camera.position.set(0, 2.2, 8.8);

  return {
    id: 'S20',
    render({ t, width, height, sfx, gfx }: SceneUpdateParams) {
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();

      // Progressive swarm acceleration (0.0 -> 1.0 over 11s)
      const swarmPhase = smoothstep(0.6, 10.6, t);
      const orbit = smoothstep(0.0, 11.8, t);
      camera.position.set(
        Math.sin(orbit * 1.45 - 0.5) * 6.8,
        1.75 + Math.sin(orbit * Math.PI) * 1.9,
        8.6 - orbit * 4.4,
      );
      camera.lookAt(0, 1.25, -3.6);

      rig.renderMirrorAndSwarm(gfx.renderer, camera, t, swarmPhase);

      if (t > 0.7) sfx.cueOnce('S20_w1', 'whoosh', 0, 0.85);
      if (t > 2.8) sfx.cueOnce('S20_p1', 'paper_flip', 1, 0.9);
      if (t > 5.4) sfx.cueOnce('S20_core', 'crystal_ping', 2, 0.95);
      if (t > 8.2) sfx.cueOnce('S20_blast', 'slam_impact', 3, 1.0);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S20_hdr',
          text: '企业级多 Agent 群脑 · 实时吞吐万份临床与合规卷宗',
          x: 960,
          y: 92,
          size: 48,
          font: 'F1',
          sculpt: 'bevel_cyan',
          emblem: 'spark',
          emblemColor: '#38BDF8',
        },
        t,
      );

      // 3 Hard Pharma-AI Proof Badges appearing cleanly along the lower horizon
      const metrics = [
        {
          id: 'm1',
          text: `临床前研发 ${FACTS.aiProductivity.preclinicalBefore} → ${FACTS.aiProductivity.preclinicalAfter}`,
          x: 375,
          at: 2.2,
        },
        {
          id: 'm2',
          text: `临床受试者匹配精度 ${FACTS.aiProductivity.trialMatchAccuracy}`,
          x: 960,
          at: 4.4,
        },
        {
          id: 'm3',
          text: `制药视觉质检准确率 ${FACTS.aiProductivity.visionQcAccuracy}`,
          x: 1545,
          at: 6.6,
        },
      ];

      metrics.forEach((m) => {
        const sp = evalSpringStep(Math.max(0, t - m.at), 'precision');
        if (sp > 0.02) {
          overlay.drawBlock(
            {
              id: `S20_${m.id}`,
              text: m.text,
              x: m.x,
              y: 925,
              size: 32,
              font: 'F5',
              color: '#F8FAFC',
              badgeFill: 'rgba(5, 9, 18, 0.88)',
              badgeBorder: '#38BDF8',
              alpha: clamp(sp * 1.4, 0, 1),
              scaleX: 0.86 + sp * 0.14,
              scaleY: 0.86 + sp * 0.14,
            },
            t,
          );
        }
      });

      // Climax swarm verdict (8.5s - 12.0s)
      const climax = evalSpringStep(Math.max(0, t - 8.5), 'snappy');
      if (climax > 0.02) {
        overlay.drawBlock(
          {
            id: 'S20_climax',
            text: '从单点聊天工具 → 嵌入全业务流的自主生产引擎',
            x: 960,
            y: 215,
            size: 42,
            font: 'F2',
            sculpt: 'bevel_gold',
            alpha: clamp(climax * 1.3, 0, 1),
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
