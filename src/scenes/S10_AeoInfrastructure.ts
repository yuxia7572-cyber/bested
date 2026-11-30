import * as THREE from 'three';
import { clamp, evalSpringStep, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { FACTS } from '../data/facts';
import { createBrushedMetalMaps, createSoftContactShadowTexture } from '../kits/pbrMaterials';
import { createBiotechHelixCore } from '../kits/sculpturalModels';
import { createWarmRoomRig } from '../kits/warmRoomRig';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

function createAcademicEvidenceCardTex(title: string, metric: string, sub: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#FCF9F2';
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = '#C8963E';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 304);

  ctx.fillStyle = '#1E293B';
  ctx.font = "700 20px 'JetBrains Mono', monospace";
  ctx.fillText('AEO · PEER-REVIEWED EVIDENCE', 28, 44);

  ctx.fillStyle = '#B45309';
  ctx.font = "900 54px 'JetBrains Mono', monospace";
  ctx.fillText(metric, 28, 124);

  ctx.fillStyle = '#111827';
  ctx.font = "900 32px 'Noto Serif SC', serif";
  ctx.fillText(title, 28, 192);

  ctx.fillStyle = '#475569';
  ctx.font = "700 22px 'Noto Sans SC', sans-serif";
  ctx.fillText(sub, 28, 246);

  // Subtle citation waveform
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 14; i++) {
    const x = 310 + i * 12;
    const y = 135 - Math.pow(i / 14, 2.0) * 65;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBrassScaleTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 160, 0);
  grad.addColorStop(0, '#B8893A');
  grad.addColorStop(0.5, '#F0CC7B');
  grad.addColorStop(1, '#9E7128');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 160, 512);

  ctx.strokeStyle = '#3B280D';
  ctx.fillStyle = '#2B1B07';
  ctx.font = "700 18px 'JetBrains Mono', monospace";
  for (let i = 0; i <= 50; i++) {
    const y = 500 - i * 9.5;
    const major = i % 10 === 0;
    const mid = i % 5 === 0;
    const len = major ? 54 : mid ? 36 : 20;
    ctx.lineWidth = major ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(len, y);
    ctx.stroke();
    if (major && i > 0) {
      ctx.fillText(`${Math.round((i / 50) * 60)}%`, 64, y + 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * S10: AEO 学术数字基建 · 0.72% → 60% (83× 信任跃迁)
 * Rebuilt inside the Warm Afternoon Sunlit Study Room (`warmRoomRig.ts`):
 * - NO ugly dark grey/green floor or green aurora backdrop!
 * - Real enclosed sunny room with triple-arched windows, swaying garden trees, oak plank floor,
 *   bookshelf, terracotta plant, volumetric sunbeams, and golden CoC dust motes.
 * - On the sunlit oak long-table:
 *   Left (0.72%): scattered legacy marketing leaflets + low bronze micro-plinth.
 *   Right (60% · 83x): precision stacked warm-amber optical glass + brushed-brass tower
 *   embedded with clinical journal evidence plaques & topped by a glass-domed biotech helix!
 */
export function createS10AeoInfrastructure(gfx: GfxKernel): CinemaScene {
  const roomEnv = gfx.createGradientEnvMap(
    '#FFF4D8',
    '#E8C58E',
    '#4A311B',
    new THREE.Vector3(-0.36, 0.52, -0.77),
    '#FFF1CC',
    1.3,
  );
  const room = createWarmRoomRig(roomEnv, gfx.isSoftwareGl, {
    dustCount: gfx.isSoftwareGl ? 520 : 1000,
    focusDist: 4.5,
    aperture: 0.025,
  });
  const scene = room.scene;
  const tableTop = room.tableTopGroup;

  const maps = createBrushedMetalMaps(512);
  const contactTex = createSoftContactShadowTexture(256);
  const scaleTex = createBrassScaleTex();
  const cardTexA = createAcademicEvidenceCardTex('循证医学学术资产', '60%', '主流 AI 权威信源提及率');
  const cardTexB = createAcademicEvidenceCardTex('行业临床研究图谱', '83×', '较传统科普水文信任跃迁');
  const cardTexLegacy = createAcademicEvidenceCardTex('传统单向软文投放', '0.72%', 'AI 答案引擎有效引用率');

  const extraGeos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#DFAF4F',
    metalness: 0.92,
    roughness: 0.2,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
  });
  const bronzeDarkMat = new THREE.MeshStandardMaterial({
    color: '#6E502A',
    metalness: 0.8,
    roughness: 0.36,
    normalMap: maps.normalMap,
  });
  const amberGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#F59E0B',
    emissive: '#B45309',
    emissiveIntensity: 0.14,
    metalness: 0.05,
    roughness: 0.08,
    transmission: 0.68,
    thickness: 0.9,
    ior: 1.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const clearDomeMat = new THREE.MeshPhysicalMaterial({
    color: '#FFFBEB',
    metalness: 0.04,
    roughness: 0.05,
    transmission: 0.85,
    thickness: 0.3,
    ior: 1.48,
    transparent: true,
    opacity: 0.42,
  });
  const scaleMat = new THREE.MeshStandardMaterial({
    map: scaleTex,
    metalness: 0.78,
    roughness: 0.24,
  });
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const contactGeo = new THREE.PlaneGeometry(1, 1);
  contactGeo.rotateX(-Math.PI / 2);
  extraGeos.push(contactGeo);
  extraMats.push(brassMat, bronzeDarkMat, amberGlassMat, clearDomeMat, scaleMat, contactMat);

  // --- LEFT SIDE (0.72% Baseline): Legacy Paper Leaflets & Low Bronze Plinth ---
  const leftGroup = new THREE.Group();
  leftGroup.position.set(-2.25, 0, 0.28);
  tableTop.add(leftGroup);

  const shadowL = new THREE.Mesh(contactGeo, contactMat);
  shadowL.position.set(0, 0.002, 0);
  shadowL.scale.set(1.9, 1, 1.4);
  leftGroup.add(shadowL);

  // Scattered legacy printed flyers
  const leafletGeo = new THREE.BoxGeometry(0.66, 0.008, 0.88);
  const leafletMat = new THREE.MeshStandardMaterial({ map: cardTexLegacy, roughness: 0.86 });
  extraGeos.push(leafletGeo);
  extraMats.push(leafletMat);
  for (let i = 0; i < 4; i++) {
    const lf = new THREE.Mesh(leafletGeo, leafletMat);
    lf.position.set((i - 1.5) * 0.14, 0.006 + i * 0.009, (i % 2 - 0.5) * 0.15);
    lf.rotation.y = -0.3 + i * 0.22;
    lf.castShadow = true;
    lf.receiveShadow = true;
    leftGroup.add(lf);
  }

  // Low dark-bronze 0.72% benchmark cylinder plinth
  const lowPlinthGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.11, 28);
  extraGeos.push(lowPlinthGeo);
  const lowPlinth = new THREE.Mesh(lowPlinthGeo, bronzeDarkMat);
  lowPlinth.position.set(0.45, 0.055, -0.22);
  lowPlinth.castShadow = true;
  lowPlinth.receiveShadow = true;
  leftGroup.add(lowPlinth);

  // --- RIGHT SIDE (60% · 83× Amber Glass & Brushed Brass Monument Tower) ---
  const rightGroup = new THREE.Group();
  rightGroup.position.set(1.55, 0, -0.1);
  tableTop.add(rightGroup);

  const shadowR = new THREE.Mesh(contactGeo, contactMat);
  shadowR.position.set(0, 0.002, 0);
  shadowR.scale.set(2.5, 1, 2.2);
  rightGroup.add(shadowR);

  // Beveled octagonal stepped brass base
  const baseShape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * 0.92;
    const y = Math.sin(a) * 0.92;
    if (i === 0) baseShape.moveTo(x, y);
    else baseShape.lineTo(x, y);
  }
  baseShape.closePath();
  const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.028,
    bevelSegments: 2,
  });
  baseGeo.rotateX(-Math.PI / 2);
  extraGeos.push(baseGeo);
  const baseMesh = new THREE.Mesh(baseGeo, bronzeDarkMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  rightGroup.add(baseMesh);

  // Vertical calibrated millimeter-scale brass spine column
  const railGeo = new THREE.BoxGeometry(0.18, 2.55, 0.08);
  extraGeos.push(railGeo);
  const railMesh = new THREE.Mesh(railGeo, scaleMat);
  railMesh.position.set(-0.62, 1.38, 0.25);
  railMesh.rotation.y = 0.28;
  railMesh.castShadow = true;
  rightGroup.add(railMesh);

  // 7 Stacked Chamfered Warm-Amber Optical Glass Blocks ascending inside brass collars
  const tierShape = new THREE.Shape();
  const tw = 0.62;
  const td = 0.44;
  const tr = 0.08;
  tierShape.moveTo(-tw + tr, -td);
  tierShape.lineTo(tw - tr, -td);
  tierShape.quadraticCurveTo(tw, -td, tw, -td + tr);
  tierShape.lineTo(tw, td - tr);
  tierShape.quadraticCurveTo(tw, td, tw - tr, td);
  tierShape.lineTo(-tw + tr, td);
  tierShape.quadraticCurveTo(-tw, td, -tw, td - tr);
  tierShape.lineTo(-tw, -td + tr);
  tierShape.quadraticCurveTo(-tw, -td, -tw + tr, -td);

  const blockGeo = new THREE.ExtrudeGeometry(tierShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  blockGeo.rotateX(-Math.PI / 2);
  const collarGeo = new THREE.BoxGeometry(1.32, 0.026, 0.96);
  extraGeos.push(blockGeo, collarGeo);

  const glassTiers: THREE.Group[] = [];
  for (let i = 0; i < 7; i++) {
    const tierG = new THREE.Group();
    const scaleDecay = 1.0 - i * 0.045;
    const glassBlock = new THREE.Mesh(blockGeo, amberGlassMat);
    glassBlock.scale.set(scaleDecay, 1, scaleDecay);
    glassBlock.castShadow = true;
    glassBlock.receiveShadow = true;

    const collar = new THREE.Mesh(collarGeo, brassMat);
    collar.scale.set(scaleDecay, 1, scaleDecay);
    collar.position.y = 0.245;
    collar.castShadow = true;

    tierG.add(glassBlock, collar);
    tierG.position.set(0, 0.14 + i * 0.275, 0);
    tierG.scale.setScalar(0.01);
    rightGroup.add(tierG);
    glassTiers.push(tierG);
  }

  // Two high-DPI Clinical Journal Evidence Cards mounted cleanly on brass easel brackets
  const cardGeo = new THREE.BoxGeometry(0.86, 0.54, 0.025);
  const cardMatA = new THREE.MeshStandardMaterial({ map: cardTexA, roughness: 0.35, metalness: 0.06 });
  const cardMatB = new THREE.MeshStandardMaterial({ map: cardTexB, roughness: 0.35, metalness: 0.06 });
  extraGeos.push(cardGeo);
  extraMats.push(cardMatA, cardMatB);

  const cardEaselA = new THREE.Mesh(cardGeo, [brassMat, brassMat, brassMat, brassMat, cardMatA, brassMat]);
  cardEaselA.position.set(0.55, 0.85, 0.52);
  cardEaselA.rotation.set(-0.18, -0.32, 0);
  cardEaselA.castShadow = true;

  const cardEaselB = new THREE.Mesh(cardGeo, [brassMat, brassMat, brassMat, brassMat, cardMatB, brassMat]);
  cardEaselB.position.set(-0.68, 1.38, 0.45);
  cardEaselB.rotation.set(-0.12, 0.34, 0);
  cardEaselB.castShadow = true;
  rightGroup.add(cardEaselA, cardEaselB);

  // Crown Cloche Dome + Sculpted Gold Biotech Double-Helix at Apex of the 83x Tower!
  const apexGroup = new THREE.Group();
  apexGroup.position.set(0, 2.08, 0);
  const helix = createBiotechHelixCore(brassMat, amberGlassMat, brassMat, 0.72, 0.22);
  helix.position.y = 0.44;
  const domeGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.86, 28, 1, true);
  const domeTopGeo = new THREE.SphereGeometry(0.36, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const domeRimGeo = new THREE.TorusGeometry(0.36, 0.022, 12, 36);
  domeRimGeo.rotateX(Math.PI / 2);
  extraGeos.push(domeGeo, domeTopGeo, domeRimGeo);

  const domeCyl = new THREE.Mesh(domeGeo, clearDomeMat);
  domeCyl.position.y = 0.43;
  const domeCap = new THREE.Mesh(domeTopGeo, clearDomeMat);
  domeCap.position.y = 0.86;
  const domeRim = new THREE.Mesh(domeRimGeo, brassMat);
  domeRim.position.y = 0.02;
  apexGroup.add(helix, domeCyl, domeCap, domeRim);
  rightGroup.add(apexGroup);

  // Connecting Brushed-Brass Optical Trajectory Arc from 0.72% Left Plinth -> 60% Right Tower
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.80, 0.11, 0.06),
    new THREE.Vector3(-0.65, 0.26, 0.18),
    new THREE.Vector3(0.35, 0.82, 0.05),
    new THREE.Vector3(1.15, 2.15, -0.04),
  ]);
  const bridgeGeo = new THREE.TubeGeometry(bridgeCurve, 64, 0.024, 10, false);
  extraGeos.push(bridgeGeo);
  const bridgeMesh = new THREE.Mesh(bridgeGeo, brassMat);
  bridgeMesh.castShadow = true;
  tableTop.add(bridgeMesh);

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 45);
  camera.filmGauge = 36;
  camera.setFocalLength(35);

  return {
    id: 'S10',
    getCameraRange: () => ({ near: 0.1, far: 45 }),
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      camera.aspect = width / Math.max(1, height);

      // Animate glass monument blocks ascending smoothly on beats
      glassTiers.forEach((tier, i) => {
        const sp = evalSpringStep(Math.max(0, t - (1.2 + i * 0.42)), 'snappy');
        tier.scale.setScalar(Math.max(0.01, clamp(sp, 0, 1.06)));
      });

      const apexSp = evalSpringStep(Math.max(0, t - 4.0), 'monolith');
      apexGroup.scale.setScalar(Math.max(0.01, apexSp));
      helix.rotation.y = t * 0.75;

      const cardASp = evalSpringStep(Math.max(0, t - 2.4), 'precision');
      cardEaselA.scale.setScalar(Math.max(0.01, cardASp));
      const cardBSp = evalSpringStep(Math.max(0, t - 3.6), 'precision');
      cardEaselB.scale.setScalar(Math.max(0.01, cardBSp));

      const arcP = smoothstep(0.8, 4.2, t);
      bridgeGeo.setDrawRange(0, Math.floor(arcP * (bridgeGeo.index?.count ?? 0)));

      // Full-duration continuous jib sweep across the warm afternoon study room
      const pan = smoothstep(0.0, profile.durationSec, t);
      camera.position.set(
        THREE.MathUtils.lerp(-2.55, 1.45, pan) + Math.sin(t * 0.4) * 0.12,
        THREE.MathUtils.lerp(1.15, 2.25, pan),
        THREE.MathUtils.lerp(4.65, 3.85, pan),
      );
      camera.lookAt(
        THREE.MathUtils.lerp(-0.95, 0.85, pan),
        THREE.MathUtils.lerp(0.35, 1.25, pan),
        -0.25,
      );
      camera.updateProjectionMatrix();

      room.update(t, camera.position);
      g.renderer.render(scene, camera);

      if (t > 0.6) sfx.cueOnce('S10_s1', 'wood_click', 0, 0.75);
      if (t > 2.2) sfx.cueOnce('S10_s2', 'slot_tick', 1, 0.85);
      if (t > 3.8) sfx.cueOnce('S10_apex', 'pneumatic_thud', 2, 0.95);
      if (t > 4.6) sfx.cueOnce('S10_bell', 'glass_chime_noise', 3, 0.9);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      overlay.drawBlock(
        {
          id: 'S10_hdr',
          text: 'AEO 学术数字基建 · 把医学证据沉淀为 AI 首选权威信源',
          x: 960,
          y: 86,
          size: 44,
          font: 'F1',
          color: '#1C1917',
          sculpt: 'ink_press',
          emblem: 'dna',
          emblemColor: '#B45309',
          badgeFill: 'rgba(252, 248, 240, 0.9)',
          badgeBorder: 'rgba(212, 154, 52, 0.6)',
        },
        t,
      );

      const b1 = smoothstep(0.9, 1.5, t);
      if (b1 > 0.02) {
        overlay.drawBlock(
          {
            id: 'S10_before',
            text: `传统水文 AI 引用率 ${FACTS.aiProductivity.aeoBefore}`,
            x: 375,
            y: 785,
            size: 32,
            font: 'F5',
            color: '#1F2937',
            badgeFill: 'rgba(252, 248, 240, 0.92)',
            badgeBorder: 'rgba(107, 114, 128, 0.45)',
            alpha: b1,
          },
          t,
        );
      }

      const sp = evalSpringStep(Math.max(0, t - 3.8), 'heavy');
      if (sp > 0.02) {
        overlay.drawBlock(
          {
            id: 'S10_83x',
            text: `${FACTS.aiProductivity.aeoBefore} → ${FACTS.aiProductivity.aeoAfter} · ${FACTS.aiProductivity.aeoMultiplier} 信任跃迁`,
            x: 960,
            y: 235,
            size: 72,
            font: 'F2',
            sculpt: 'bevel_gold',
            emblem: 'arrow_up',
            emblemColor: '#FEF08A',
            alpha: clamp(sp * 1.4, 0, 1),
            scaleX: 0.84 + sp * 0.16,
            scaleY: 0.84 + sp * 0.16,
            blur: (1 - clamp(sp, 0, 1)) * 10,
          },
          t,
        );
      }

      const sub = smoothstep(5.4, 6.1, t);
      if (sub > 0.02) {
        overlay.drawBlock(
          {
            id: 'S10_sub',
            text: '结构化临床知识图谱 × 期刊实证引用 × 20+ 院士共识背书',
            x: 1180,
            y: 905,
            size: 32,
            font: 'F3',
            color: '#1C1917',
            badgeFill: 'rgba(252, 248, 240, 0.92)',
            badgeBorder: 'rgba(212, 154, 52, 0.65)',
            alpha: sub,
          },
          t,
        );
      }
    },
    dispose() {
      maps.dispose();
      contactTex.dispose();
      scaleTex.dispose();
      cardTexA.dispose();
      cardTexB.dispose();
      cardTexLegacy.dispose();
      extraGeos.forEach((g) => g.dispose());
      extraMats.forEach((m) => m.dispose());
      room.dispose();
      roomEnv.dispose();
    },
  };
}
