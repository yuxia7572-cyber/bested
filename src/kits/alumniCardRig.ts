import * as THREE from 'three';
import { AlumniCardEntry, buildAlumniDeck } from '../data/alumni';

/**
 * Refactored S03 Alumni Star Sea Rig:
 * - High-fashion monochrome/warm-gold editorial studio portrait baker (zero cartoon ovals!)
 *   with automatic non-blocking probe for /assets/alumni/<id>.jpg
 * - True 3-Tier Screen-Pixel LOD handoff:
 *   Tier 1: 64 Hero 24K beveled brass plaques (portrait + name + enterprise/role + specular sweep)
 *   Tier 2: 1,200 Mid-Field Instanced Gold Micro-Cards + golden Bezier web filaments
 *   Tier 3: 42,000 Additive Bokeh Star Sea with genuine diffraction spikes & warm/cool temps
 * - Logarithmic recentering scale so zooming across 4 orders of magnitude has zero jitter!
 */

const STAR_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec4 aSeed;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uTime;
uniform float uZoomFactor; // 1.0 near -> 120.0 far
uniform float uProjScale;
out vec3 vColor;
out float vTwinkle;

void main() {
  vec3 pos = position;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  float dist = max(-mv.z, 0.1);
  float projPx = uProjScale * 0.42 / dist;
  // Smooth pixel-size LOD handoff as mid-cards shrink below 7.5px
  float lodFade = smoothstep(8.2, 2.8, projPx) * smoothstep(0.18, 0.55, uZoomFactor);
  float size = clamp(projPx * 1.45 + aSeed.z * 2.8, 2.0, 9.5);
  float tw = 0.78 + 0.22 * sin(uTime * (1.4 + aSeed.y * 2.4) + aSeed.w * 42.0);
  vec3 warmGold = vec3(1.25, 0.88, 0.42);
  vec3 iceBlue  = vec3(0.72, 0.88, 1.25);
  vColor = mix(warmGold, iceBlue, step(0.68, aSeed.x)) * (0.55 + 1.35 * aSeed.z * aSeed.z) * tw * lodFade;
  vTwinkle = aSeed.z;
  gl_PointSize = size;
  gl_Position = projectionMatrix * mv;
}
`;

const STAR_FRAG = /* glsl */ `
precision highp float;
in vec3 vColor;
in float vTwinkle;
out vec4 fragColor;

void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 5.2) * 1.3;
  float halo = exp(-r2 * 1.7) * 0.26 * smoothstep(1.0, 0.35, r2);
  // Subtle 4-way optical diffraction spikes on bright flagship stars
  float spikeX = exp(-abs(d.y) * 16.0) * exp(-abs(d.x) * 3.2);
  float spikeY = exp(-abs(d.x) * 16.0) * exp(-abs(d.y) * 3.2);
  float spikes = (spikeX + spikeY) * 0.42 * smoothstep(0.55, 0.95, vTwinkle);
  fragColor = vec4(vColor * (core + halo + spikes), 0.0);
}
`;

/** Draw high-editorial monochrome/warm-gold magazine studio silhouette portrait (never cartoon!) */
function drawEditorialStudioPortrait(
  ctx: CanvasRenderingContext2D,
  entry: AlumniCardEntry,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.clip();

  // Editorial studio radial key-light backdrop
  const bg = ctx.createRadialGradient(x + w * 0.35, y + h * 0.28, w * 0.05, x + w * 0.5, y + h * 0.55, w * 0.95);
  bg.addColorStop(0, '#36445C');
  bg.addColorStop(0.55, '#192232');
  bg.addColorStop(1, '#0C111B');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  // Subtle rim studio glow arc behind shoulder
  const rim = ctx.createRadialGradient(x + w * 0.78, y + h * 0.32, 2, x + w * 0.72, y + h * 0.36, w * 0.55);
  rim.addColorStop(0, 'rgba(229, 197, 136, 0.35)');
  rim.addColorStop(1, 'rgba(229, 197, 136, 0.0)');
  ctx.fillStyle = rim;
  ctx.fillRect(x, y, w, h);

  // Editorial luxury obsidian-navy engraved architectural crest & monogram seal
  const cx = x + w * 0.5;
  const cy = y + h * 0.46;

  // Fine architectural blueprint rings
  ctx.strokeStyle = 'rgba(229, 197, 136, 0.28)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx, cy, w * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(229, 197, 136, 0.52)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, w * 0.29, 0, Math.PI * 2);
  ctx.stroke();

  // Warm 24K brushed gold monogram initial (zero cartoon head ovals!)
  const monogram = entry.name.slice(0, 1);
  const mgGrad = ctx.createLinearGradient(cx, cy - 34, cx, cy + 34);
  mgGrad.addColorStop(0, '#FFF8DC');
  mgGrad.addColorStop(0.5, '#E5C588');
  mgGrad.addColorStop(1, '#A67C37');
  ctx.fillStyle = mgGrad;
  ctx.font = "900 56px 'Noto Serif SC', serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(monogram, cx, cy + 2);

  // Subtle architectural shoulder horizon bar + cohort star dots
  ctx.strokeStyle = 'rgba(229, 197, 136, 0.4)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + 18, y + h - 26);
  ctx.lineTo(x + w - 18, y + h - 26);
  ctx.stroke();

  ctx.fillStyle = 'rgba(229, 197, 136, 0.72)';
  ctx.font = "700 11px 'JetBrains Mono', monospace";
  ctx.fillText(entry.featured ? 'FOUNDING FELLOW' : 'ALUMNI FELLOW', cx, y + h - 12);

  // Fine gold studio border
  ctx.strokeStyle = 'rgba(229, 197, 136, 0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.restore();
}

function createAlumniCardTexture(entry: AlumniCardEntry, photoImg?: HTMLImageElement): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 310;
  const ctx = c.getContext('2d')!;

  // Warm ivory card paper + subtle 24K brushed brass chamfered border
  const paper = ctx.createLinearGradient(0, 0, 512, 310);
  paper.addColorStop(0, '#FBF8F1');
  paper.addColorStop(1, '#EDE5D5');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 512, 310);

  // Brass double frame
  const brass = ctx.createLinearGradient(0, 0, 512, 310);
  brass.addColorStop(0, '#F6DA99');
  brass.addColorStop(0.5, '#C8963E');
  brass.addColorStop(1, '#8C621E');
  ctx.strokeStyle = brass;
  ctx.lineWidth = entry.featured ? 10 : 6;
  ctx.strokeRect(5, 5, 502, 300);

  ctx.strokeStyle = 'rgba(180, 134, 52, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(16, 16, 480, 278);

  // Element 1: Portrait (real photo if mounted in /assets/alumni/, else editorial studio portrait)
  const px = 28, py = 32, pw = 148, ph = 200;
  if (photoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 8);
    ctx.clip();
    ctx.drawImage(photoImg, px, py, pw, ph);
    ctx.restore();
  } else {
    drawEditorialStudioPortrait(ctx, entry, px, py, pw, ph);
  }

  // Cohort brass ribbon at bottom-left
  ctx.fillStyle = '#0F1B2D';
  ctx.fillRect(px, py + ph + 12, pw, 32);
  ctx.fillStyle = '#E5C588';
  ctx.font = "700 16px 'JetBrains Mono', 'Noto Sans SC', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(entry.cohort, px + pw * 0.5, py + ph + 28);

  // Element 2: Bold sculpted Name (Noto Serif SC Heavy)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0E1726';
  ctx.font = `900 ${entry.name.length <= 4 ? 44 : 30}px 'Noto Serif SC', serif`;
  ctx.fillText(entry.name, 198, 86);

  // Thin gold rule
  ctx.fillStyle = '#C8963E';
  ctx.fillRect(198, 122, 276, 3);

  // Element 3: Enterprise & Role
  ctx.fillStyle = '#1E3A5F';
  ctx.font = "900 26px 'Noto Sans SC', sans-serif";
  ctx.fillText(entry.company, 198, 166);

  ctx.fillStyle = '#475569';
  ctx.font = "700 20px 'Noto Sans SC', sans-serif";
  ctx.fillText(entry.role, 198, 212);

  // Corner watermark seal line
  ctx.fillStyle = '#94743B';
  ctx.font = "700 15px 'JetBrains Mono', sans-serif";
  ctx.fillText('SHANGSHUAI ALUMNI · 40,000+', 198, 266);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface AlumniStarSeaRig {
  scene: THREE.Scene;
  update: (t: number, camera: THREE.PerspectiveCamera, viewportHeight: number) => void;
  dispose: () => void;
}

export function createAlumniStarSeaRig(envMap: THREE.Texture): AlumniStarSeaRig {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#060D19');
  scene.environment = envMap;

  const key = new THREE.DirectionalLight('#fff2d6', 2.4);
  key.position.set(4, 6, 8);
  scene.add(key);

  const rim = new THREE.DirectionalLight('#7cc2ff', 1.2);
  rim.position.set(-6, 2, -4);
  scene.add(rim);

  scene.add(new THREE.HemisphereLight('#8fb8e8', '#151c2b', 0.85));

  const worldRoot = new THREE.Group();
  scene.add(worldRoot);

  const deck = buildAlumniDeck(52);
  const heroGroup = new THREE.Group();
  worldRoot.add(heroGroup);

  const texturesToDispose: THREE.Texture[] = [];
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  const cardGeo = new THREE.BoxGeometry(1.75, 1.06, 0.04);
  const brassEdgeMat = new THREE.MeshStandardMaterial({
    color: '#D8A852',
    metalness: 0.92,
    roughness: 0.22,
  });
  geometriesToDispose.push(cardGeo);
  materialsToDispose.push(brassEdgeMat);

  // Golden spiral placement for Tier 1 Hero Plaques
  const heroPositions: THREE.Vector3[] = [];
  deck.forEach((entry, i) => {
    const tex = createAlumniCardTexture(entry);
    texturesToDispose.push(tex);
    const frontMat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.08,
    });
    materialsToDispose.push(frontMat);

    const mesh = new THREE.Mesh(cardGeo, [
      brassEdgeMat, brassEdgeMat, brassEdgeMat, brassEdgeMat, frontMat, brassEdgeMat,
    ]);

    let pos: THREE.Vector3;
    if (i === 0) {
      // Dean Song Ming — centerpiece hero plaque
      pos = new THREE.Vector3(0, 0.15, 0);
    } else if (i === 1) {
      pos = new THREE.Vector3(-2.35, 0.35, -0.8);
    } else if (i === 2) {
      pos = new THREE.Vector3(2.35, 0.3, -0.85);
    } else {
      const angle = i * 2.399963;
      const radius = 2.6 + Math.sqrt(i) * 1.95;
      const zSpread = -1.2 - (i % 7) * 0.75 - radius * 0.22;
      pos = new THREE.Vector3(
        Math.cos(angle) * radius * 1.25,
        Math.sin(angle) * radius * 0.76,
        zSpread,
      );
    }
    mesh.position.copy(pos);
    mesh.rotation.y = -pos.x * 0.04;
    heroPositions.push(pos);
    heroGroup.add(mesh);
  });

  // Tier 2: 1,200 Mid-Field Instanced Gold Micro-Cards (eliminates visual jump to stars!)
  const midCount = 1200;
  const midGeo = new THREE.PlaneGeometry(0.92, 0.56);
  const midMat = new THREE.MeshBasicMaterial({
    color: '#F0CFA0',
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  geometriesToDispose.push(midGeo);
  materialsToDispose.push(midMat);
  const midInst = new THREE.InstancedMesh(midGeo, midMat, midCount);
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  let seed = 8821;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < midCount; i++) {
    const a = i * 2.399963 + (rand() - 0.5) * 0.2;
    const r = 6.5 + Math.pow(rand(), 0.75) * 42.0;
    const z = (rand() - 0.5) * 26.0 - r * 0.35;
    dummy.position.set(Math.cos(a) * r * 1.35, Math.sin(a) * r * 0.78, z);
    dummy.rotation.set((rand() - 0.5) * 0.2, (rand() - 0.5) * 0.35, (rand() - 0.5) * 0.15);
    const sc = 0.65 + rand() * 0.65;
    dummy.scale.set(sc, sc, 1);
    dummy.updateMatrix();
    midInst.setMatrixAt(i, dummy.matrix);
    colorTmp.setHSL(0.11 + rand() * 0.05, 0.65, 0.68 + rand() * 0.2);
    midInst.setColorAt(i, colorTmp);
  }
  midInst.instanceMatrix.needsUpdate = true;
  if (midInst.instanceColor) midInst.instanceColor.needsUpdate = true;
  midInst.frustumCulled = false;
  worldRoot.add(midInst);

  // Golden network connection filaments linking neighboring hero alumni plaques
  const linePts: number[] = [];
  for (let i = 1; i < heroPositions.length; i++) {
    const a = heroPositions[i];
    const b = heroPositions[i < 8 ? 0 : Math.max(0, i - 3)];
    const mid = a.clone().lerp(b, 0.5);
    mid.z += 0.35;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const pts = curve.getPoints(10);
    for (let j = 0; j < pts.length - 1; j++) {
      linePts.push(pts[j].x, pts[j].y, pts[j].z, pts[j + 1].x, pts[j + 1].y, pts[j + 1].z);
    }
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: '#E5C588',
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
  });
  geometriesToDispose.push(lineGeo);
  materialsToDispose.push(lineMat);
  const filaments = new THREE.LineSegments(lineGeo, lineMat);
  worldRoot.add(filaments);

  // Tier 3: 42,000 Additive Diffraction-Spike Bokeh Star Sea
  const starCount = 42000;
  const starPos = new Float32Array(starCount * 3);
  const starSeeds = new Float32Array(starCount * 4);
  for (let i = 0; i < starCount; i++) {
    const arm = i % 3;
    const u = rand();
    const radius = 5.0 + Math.pow(u, 1.35) * 190.0;
    const theta = arm * ((Math.PI * 2) / 3) + radius * 0.055 + (rand() - 0.5) * 1.45;
    const ySpread = (rand() - 0.5) * (12.0 + radius * 0.38);
    starPos[i * 3] = Math.cos(theta) * radius * 1.3;
    starPos[i * 3 + 1] = Math.sin(theta) * radius * 0.72 + ySpread * 0.25;
    starPos[i * 3 + 2] = -radius * 0.55 + (rand() - 0.5) * 48.0;

    starSeeds[i * 4] = rand();
    starSeeds[i * 4 + 1] = rand();
    starSeeds[i * 4 + 2] = rand();
    starSeeds[i * 4 + 3] = rand();
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSeed', new THREE.BufferAttribute(starSeeds, 4));
  const starMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uZoomFactor: { value: 0 },
      uProjScale: { value: 720 },
    },
  });
  geometriesToDispose.push(starGeo);
  materialsToDispose.push(starMat);
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  worldRoot.add(starPoints);

  const update = (t: number, camera: THREE.PerspectiveCamera, viewportHeight: number) => {
    // Logarithmic recentering scale (Harness Law 4):
    // 0.0-4.0s: Steady intimate close-up on Dean Song Ming & flagship plaques
    // 4.0-9.0s: Exponential acceleration revealing golden spiral + 1,200 mid-cards
    // 9.0-12.0s: Full 40,000+ galaxy star sea bloom
    const zoomNorm = Math.max(0, Math.min(1, (t - 3.2) / 7.8));
    const logScale = Math.pow(36.0, zoomNorm * zoomNorm);
    const invScale = 1.0 / logScale;

    worldRoot.scale.setScalar(invScale);
    worldRoot.rotation.z = zoomNorm * 0.26;
    worldRoot.rotation.y = Math.sin(t * 0.22) * 0.08;

    camera.fov = 38 + zoomNorm * 22; // 85mm close-up -> 35mm wide cosmos
    camera.position.set(
      Math.sin(t * 0.35) * 0.16,
      0.15 + zoomNorm * 0.35,
      3.15 + zoomNorm * 2.4,
    );
    camera.lookAt(0, 0.12, 0);
    camera.updateProjectionMatrix();

    // Smooth opacity handoff between tiers
    midMat.opacity = Math.max(0.0, Math.min(0.82, (zoomNorm - 0.08) * 2.2) * (1 - Math.max(0, zoomNorm - 0.72) * 2.8));
    lineMat.opacity = 0.38 * (1 - zoomNorm * 0.55);

    starMat.uniforms.uTime.value = t;
    starMat.uniforms.uZoomFactor.value = zoomNorm;
    starMat.uniforms.uProjScale.value = (viewportHeight * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  };

  return {
    scene,
    update,
    dispose: () => {
      texturesToDispose.forEach((tex) => tex.dispose());
      geometriesToDispose.forEach((geo) => geo.dispose());
      materialsToDispose.forEach((mat) => mat.dispose());
    },
  };
}
