import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { DualSkyHorizonPass } from '../kits/dualSkyHorizon';
import { createEditorialQuadScene } from '../kits/editorialShader';
import { createSculptedSoaringBird, type SculptedBirdRig } from '../kits/sculpturalModels';
import { disposeObject3D, type CinemaScene, type SceneUpdateParams } from './sceneContext';

const S24_XUAN_PAPER_FRAG = /* glsl */ `
in vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform float uPaperAlpha;
out vec4 fragColor;

void main() {
  // Subtle 1.0-degree rotated Xuan paper archival frame echoing S22
  vec3 xuan = vec3(0.980, 0.976, 0.961) + paperTooth(vUv, uRes) * 0.95;
  vec2 p = (vUv - 0.5) * vec2(1.7778, 1.0);
  float ang = 0.01745; // exact 1.0 degree tilt!
  mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  vec2 rp = rot * p;

  float xNorm = clamp((rp.x + 0.72) / 1.44, 0.0, 1.0);
  float curveY = -0.25 + pow(xNorm, 2.2) * 0.14;
  float lineMask = aaStroke(abs(rp.y - curveY), 0.0022) * step(-0.72, rp.x) * step(rp.x, 0.72);
  vec3 goldInk = vec3(0.76, 0.58, 0.16);
  vec3 col = mix(xuan, goldInk, lineMask * 0.72);

  float frame = aaStroke(sdBox(rp, vec2(0.80, 0.42)), 0.0014);
  col = mix(col, vec3(0.75, 0.72, 0.66), frame * 0.5);

  fragColor = vec4(col, uPaperAlpha);
}
`;

export function createS24DawnAndPaperOutro(gfx: GfxKernel): CinemaScene {
  const horizonPass = new DualSkyHorizonPass(gfx.isSoftwareGl);

  const blitScene = new THREE.Scene();
  const blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blitMat = new THREE.MeshBasicMaterial({ map: null, depthTest: false, depthWrite: false });
  const blitQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blitMat);
  blitScene.add(blitQuad);

  // 3 Parametric Feathered Soaring Birds flying along curved Frenet splines over sunrise ocean
  const birdScene = new THREE.Scene();
  const birdCam = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 60);
  birdCam.position.set(0, 0.6, 8.5);
  birdScene.add(new THREE.DirectionalLight('#ffdfb0', 2.4));
  birdScene.add(new THREE.AmbientLight('#451a03', 0.9));

  const dawnCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.5, 1.4, 0.8),
      new THREE.Vector3(-1.2, 1.85, -0.4),
      new THREE.Vector3(2.8, 2.15, -1.6),
      new THREE.Vector3(6.4, 2.35, -3.2),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-5.6, 1.8, -0.8),
      new THREE.Vector3(-1.8, 2.2, -1.8),
      new THREE.Vector3(2.2, 2.45, -3.0),
      new THREE.Vector3(5.8, 2.6, -4.6),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.4, 1.05, -2.0),
      new THREE.Vector3(0.2, 1.45, -2.9),
      new THREE.Vector3(3.8, 1.75, -3.8),
      new THREE.Vector3(7.0, 1.9, -5.0),
    ]),
  ];

  const dawnBirds: Array<{ rig: SculptedBirdRig; curve: THREE.CatmullRomCurve3; speed: number; phase: number }> = [
    {
      rig: createSculptedSoaringBird({ color: '#1C110A', emissive: '#451A03', emissiveIntensity: 0.35 }),
      curve: dawnCurves[0],
      speed: 4.8,
      phase: 0.2,
    },
    {
      rig: createSculptedSoaringBird({ color: '#1C110A', emissive: '#451A03', emissiveIntensity: 0.35 }),
      curve: dawnCurves[1],
      speed: 5.2,
      phase: 1.8,
    },
    {
      rig: createSculptedSoaringBird({ color: '#1C110A', emissive: '#451A03', emissiveIntensity: 0.35 }),
      curve: dawnCurves[2],
      speed: 4.5,
      phase: 3.4,
    },
  ];
  dawnBirds.forEach((b, i) => {
    b.rig.root.scale.setScalar(1.05 - i * 0.16);
    birdScene.add(b.rig.root);
  });

  const upVec = new THREE.Vector3(0, 1, 0);
  const fwdVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const orthoUp = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();

  const paperQuad = createEditorialQuadScene(S24_XUAN_PAPER_FRAG, {
    uPaperAlpha: { value: 0 },
  });
  paperQuad.material.transparent = true;

  const ro = new THREE.Vector3();
  const target = new THREE.Vector3();

  return {
    id: 'S24',
    render({ t, globalSec, width, height, sfx, gfx: g }: SceneUpdateParams) {
      const paperAlpha = smoothstep(5.4, 6.6, t);
      if (paperAlpha < 0.99) {
        const rise = smoothstep(0.0, 6.0, t);
        ro.set(0, 1.85 + rise * 0.75, 6.6 - rise * 1.8);
        target.set(0, 0.7 + rise * 0.6, -14.0);
        const tex = horizonPass.render(g.renderer, 1, t, globalSec, ro, target, 46, width, height);
        blitMat.map = tex;
        g.renderer.autoClear = true;
        g.renderer.render(blitScene, blitCam);

        birdCam.aspect = width / Math.max(1, height);
        birdCam.updateProjectionMatrix();
        dawnBirds.forEach((b) => {
          const u = clamp(t / 6.8, 0, 0.99);
          const pos = b.curve.getPointAt(u);
          const tan = b.curve.getTangentAt(u).normalize();
          fwdVec.copy(tan);
          rightVec.crossVectors(upVec, fwdVec).normalize();
          orthoUp.crossVectors(fwdVec, rightVec).normalize();
          rotMat.makeBasis(rightVec, orthoUp, fwdVec);
          b.rig.root.position.copy(pos);
          b.rig.root.quaternion.setFromRotationMatrix(rotMat);
          b.rig.root.rotateZ(-0.12);
          b.rig.updateFlap(t, b.phase, b.speed);
        });
        g.renderer.autoClear = false;
        g.renderer.clearDepth();
        g.renderer.render(birdScene, birdCam);
        g.renderer.autoClear = true;
      }

      if (paperAlpha > 0.01) {
        paperQuad.material.uniforms.uTime.value = t;
        (paperQuad.material.uniforms.uRes.value as THREE.Vector2).set(width, height);
        paperQuad.material.uniforms.uPaperAlpha.value = paperAlpha;
        g.renderer.autoClear = paperAlpha >= 0.99;
        g.renderer.render(paperQuad.scene, paperQuad.camera);
        g.renderer.autoClear = true;
      }

      if (t > 0.8) sfx.cueOnce('S24_dawn', 'crystal_ping', 0, 0.85);
      if (t > 5.5) sfx.cueOnce('S24_paper', 'paper_flip', 1, 0.75);
      if (t > 6.8) sfx.cueOnce('S24_seal', 'wood_click', 2, 0.95);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      const dawnA = smoothstep(1.5, 2.3, t) * (1 - smoothstep(4.8, 5.4, t));
      if (dawnA > 0.02) {
        overlay.drawBlock(
          {
            id: 'S24_dawn_txt',
            text: '穿过周期迷雾 · 看见破晓之光',
            x: 960,
            y: 480,
            size: 64,
            font: 'F3',
            sculpt: 'bevel_gold',
            color: '#FFFBEB',
            alpha: dawnA,
          },
          t,
        );
      }

      const lockA = smoothstep(6.0, 6.8, t);
      if (lockA > 0.02) {
        overlay.drawBlock(
          {
            id: 'S24_brand',
            text: `${FACTS.brand.name} · ${FACTS.brand.parentName}`,
            x: 960,
            y: 280,
            size: 62,
            font: 'F1',
            sculpt: 'ink_press',
            color: '#141519',
            emblem: 'seal',
            alpha: lockA,
            blur: (1 - lockA) * 14,
          },
          t,
        );

        const mottoA = smoothstep(6.6, 7.3, t);
        if (mottoA > 0.02) {
          overlay.drawBlock(
            {
              id: 'S24_motto',
              text: FACTS.brand.motto,
              x: 960,
              y: 435,
              size: 74,
              font: 'F6',
              color: '#9A3412',
              alpha: mottoA,
              blur: (1 - mottoA) * 12,
            },
            t,
          );
        }

        const qSp = evalSpringStep(Math.max(0, t - 7.3), 'precision');
        if (qSp > 0.02) {
          overlay.drawBlock(
            {
              id: 'S24_question',
              text: FACTS.brand.finalQuestion,
              x: 960,
              y: 640,
              size: 56,
              font: 'F3',
              color: '#111827',
              badgeFill: 'rgba(250, 249, 245, 0.78)',
              badgeBorder: '#D4AF37',
              alpha: clamp(qSp * 1.4, 0, 1),
            },
            t,
          );
        }

        const footA = smoothstep(8.0, 8.7, t);
        if (footA > 0.02) {
          overlay.drawBlock(
            {
              id: 'S24_footer',
              text: `1999 — 2026 · ${FACTS.brand.yearsDeep} 载沉淀 · ${FACTS.scale.alumniCount} 医药健康企业家同行`,
              x: 960,
              y: 865,
              size: 28,
              font: 'F5',
              color: '#57534E',
              alpha: footA,
            },
            t,
          );
        }
      }
    },
    dispose() {
      horizonPass.dispose();
      paperQuad.dispose();
      dawnBirds.forEach((b) => b.rig.dispose());
      disposeObject3D(blitScene);
      disposeObject3D(birdScene);
    },
  };
}
