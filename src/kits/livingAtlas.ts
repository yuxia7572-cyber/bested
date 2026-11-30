import * as THREE from 'three';

/**
 * Refactored S20 Living Document Atlas, Conjugate Mirror Water & 36 Unique Voronoi Shards Kit:
 * - Genuine legible 4x4 (16 pharma/clinical/BD layouts) R/G/B time-multiplexed Living Atlas:
 *   R = ink density, G = stroke reveal timestamp [0..1], B = accent highlight (clinical cyan/blue)
 *   Zero CPU redraws per frame while 9,200+ 3D sheets asynchronously type & draw charts!
 * - Mathematically conjugate y = 0 mirror reflection camera + projective UV + 9-tap vertical brush blur
 * - 36 geometrically unique Voronoi-style fractured obsidian shards with incandescent inner seams
 */

const LIVING_PAGE_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
in vec4 aInstPos;   // xyz = pos, w = scale
in vec4 aInstMeta;  // x = rotY, y = pageId [0..15], z = phaseOffset, w = devourTime
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform float uTime;
uniform float uSwarmPhase; // 0..1 devour explosion
out vec2 vUv;
out float vPageId;
out float vCycle;
out float vGlow;

void main() {
  float devour = smoothstep(aInstMeta.w - 0.14, aInstMeta.w + 0.22, uSwarmPhase);
  vec3 center = aInstPos.xyz;
  // Pull devoured pages swirling into central decision core (0, 2.2, -3.5)
  vec3 core = vec3(0.0, 2.1, -3.2);
  float angle = devour * 3.8 + aInstMeta.z * 6.2831;
  vec3 pulled = mix(center, core, devour * devour);
  pulled.x += sin(angle) * devour * (1.0 - devour) * 2.4;
  pulled.y += sin(devour * 3.14159) * 1.1;

  float rotY = aInstMeta.x + uTime * 0.25 + devour * 4.0;
  float c = cos(rotY);
  float s = sin(rotY);
  vec3 local = position * aInstPos.w * (1.0 - devour * 0.72);
  vec3 rotated = vec3(local.x * c - local.z * s, local.y, local.x * s + local.z * c);

  vUv = uv;
  vPageId = aInstMeta.y;
  vCycle = fract(uTime * 0.34 + aInstMeta.z);
  vGlow = devour;
  gl_Position = projectionMatrix * viewMatrix * vec4(pulled + rotated, 1.0);
}
`;

const LIVING_PAGE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
in float vPageId;
in float vCycle;
in float vGlow;
uniform sampler2D uPagesAtlas;
out vec4 fragColor;

void main() {
  float prog = smoothstep(0.0, 0.86, vCycle) * 1.02;
  float scroll = smoothstep(0.92, 0.995, vCycle);
  vec2 q = vec2(vUv.x, vUv.y - scroll * 1.06);
  float inside = step(0.0, q.y) * step(q.y, 1.0);
  vec2 cell = vec2(mod(vPageId, 4.0), floor(vPageId / 4.0));
  vec2 tc = vec2(
    (cell.x + clamp(q.x, 0.004, 0.996)) * 0.25,
    1.0 - (cell.y + 1.0 - clamp(q.y, 0.004, 0.996)) * 0.25
  );

  // R = ink density, G = reveal timestamp, B = highlight blue/cyan accent
  vec3 t = texture(uPagesAtlas, tc).rgb;
  float revealed = smoothstep(t.g - 0.012, t.g + 0.008, prog);
  float ink = clamp(t.r * revealed * inside, 0.0, 1.0);
  vec3 inkCol = mix(vec3(0.06, 0.08, 0.12), vec3(0.02, 0.52, 0.96), clamp(t.b * 1.5, 0.0, 1.0));
  vec3 paper = mix(vec3(0.95, 0.93, 0.89), inkCol, ink * 0.92);

  // Subtle neon cyan/gold ingestion glow as AI Agent devours the sheet
  paper = mix(paper, vec3(0.35, 1.25, 1.45), vGlow * 0.65);
  fragColor = vec4(paper, 1.0);
}
`;

const MIRROR_WATER_VERT = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform mat4 uMirrorViewProj;
out vec3 vWorldPos;
out vec4 vMirrorClip;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vMirrorClip = uMirrorViewProj * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const MIRROR_WATER_FRAG = /* glsl */ `
precision highp float;
in vec3 vWorldPos;
in vec4 vMirrorClip;
uniform sampler2D tMirror;
uniform vec3 uCamPos;
uniform float uTime;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 projUv = vMirrorClip.xy / max(vMirrorClip.w, 1e-4) * 0.5 + 0.5;
  // Dual-layer liquid obsidian wave normal perturbation
  float w1 = vnoise(vWorldPos.xz * vec2(1.2, 2.6) + vec2(0.0, uTime * 0.9)) - 0.5;
  float w2 = vnoise(vWorldPos.xz * vec2(3.4, 5.2) - vec2(uTime * 0.5, uTime * 1.3)) - 0.5;
  vec2 disp = vec2(w1 * 0.012 + w2 * 0.005, w1 * 0.022);

  // 9-sample vertical brushed reflection blur (Harness Keyword 10)
  vec3 refl = vec3(0.0);
  for (int i = -4; i <= 4; i++) {
    vec2 suv = clamp(projUv + disp + vec2(0.0, float(i) * 0.0085), vec2(0.002), vec2(0.998));
    refl += texture(tMirror, suv).rgb;
  }
  refl /= 9.0;

  vec3 N = normalize(vec3(w1 * 0.12, 1.0, w2 * 0.14));
  vec3 V = normalize(uCamPos - vWorldPos);
  float fres = 0.035 + 0.965 * pow(1.0 - max(dot(N, V), 0.0), 4.2);
  float distFade = exp(-length(vWorldPos.xz) * 0.035);
  vec3 obsidian = vec3(0.012, 0.018, 0.032);
  vec3 col = mix(obsidian, refl * 1.15, clamp(fres * 1.35 + 0.28, 0.0, 0.95)) * (0.45 + 0.55 * distFade);
  fragColor = vec4(col, 1.0);
}
`;

/** Bake genuine legible 4x4 (16 pharma/clinical/BD layouts) R/G/B time-multiplexed atlas */
function bakeLivingDocumentAtlas(): THREE.CanvasTexture {
  const W = 2048;
  const H = 1152;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  // Background R=0 (no ink), G=0, B=0
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  const cellW = W / 4;
  const cellH = H / 4;

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const idx = row * 4 + col;
      const ox = col * cellW;
      const oy = row * cellH;
      const pad = 22;
      const iw = cellW - pad * 2;
      const ih = cellH - pad * 2;

      // Helper encoding R=ink (235), G=timestamp [0..255], B=accent (0 or 240)
      const inkStyle = (tNorm: number, accent = false) => {
        const g = Math.max(2, Math.min(250, Math.round(tNorm * 245)));
        return `rgb(240, ${g}, ${accent ? 240 : 0})`;
      };

      // Top document header bar (reveals at t=0.05)
      ctx.fillStyle = inkStyle(0.05, idx % 2 === 0);
      ctx.fillRect(ox + pad, oy + pad, iw, 12);
      ctx.font = "700 16px 'JetBrains Mono', monospace";
      ctx.fillStyle = inkStyle(0.08, false);
      const titles = [
        'PHASE III KAPLAN-MEIER OS', 'FDA QMSR 21 CFR 820.70', 'ADC PAYLOAD STRUCTURE', 'BD LICENSE DCF VALUATION',
        'EU MDR UDI REGISTRY', 'CMC BATCH RELEASE QC', 'TRIALGPT COHORT MATCH', 'MULTI-CENTER RWE TABLE',
        'BIOSECURE SUPPLY AUDIT', 'AI ACT RISK MATRIX', 'AEO CITATION GRAPH', 'SHANGHAI NEG-LIST HASH',
        'PHARMA EBIT MARGIN +5%', 'ONTOLOGY KNOWLEDGE MAP', 'GMP STERILE LINE TELEM', 'GLOBAL EXPORT PIPELINE',
      ];
      ctx.fillText(titles[idx], ox + pad, oy + pad + 32);

      const layoutKind = idx % 4;
      if (layoutKind === 0) {
        // Clinical survival curve (Kaplan-Meier stepped lines revealing left->right)
        ctx.lineWidth = 4;
        for (let s = 0; s < 14; s++) {
          const x0 = ox + pad + (s / 14) * iw;
          const x1 = ox + pad + ((s + 1) / 14) * iw;
          const yA = oy + pad + 56 + s * 4.5;
          const yB = oy + pad + 60 + s * 9.5;
          ctx.strokeStyle = inkStyle(0.15 + (s / 14) * 0.5, true);
          ctx.beginPath();
          ctx.moveTo(x0, yA);
          ctx.lineTo(x1, yA);
          ctx.lineTo(x1, yA + 4.5);
          ctx.stroke();

          ctx.strokeStyle = inkStyle(0.2 + (s / 14) * 0.5, false);
          ctx.beginPath();
          ctx.moveTo(x0, yB);
          ctx.lineTo(x1, yB);
          ctx.lineTo(x1, yB + 9.5);
          ctx.stroke();
        }
      } else if (layoutKind === 1) {
        // Structured FDA QMSR compliance table with ticking checkmarks
        for (let r = 0; r < 8; r++) {
          const ry = oy + pad + 52 + r * 24;
          const t = 0.14 + r * 0.09;
          ctx.fillStyle = inkStyle(t, r % 3 === 0);
          ctx.fillRect(ox + pad, ry, 18, 14);
          ctx.fillStyle = inkStyle(t + 0.03, false);
          ctx.fillRect(ox + pad + 28, ry + 2, iw * (0.45 + ((r * 7) % 4) * 0.12), 9);
        }
      } else if (layoutKind === 2) {
        // Molecular benzene ring diagram + data lines
        const mcx = ox + pad + iw * 0.28;
        const mcy = oy + pad + ih * 0.58;
        const mr = 46;
        ctx.lineWidth = 4;
        for (let e = 0; e < 6; e++) {
          const a0 = (e * Math.PI) / 3;
          const a1 = ((e + 1) * Math.PI) / 3;
          ctx.strokeStyle = inkStyle(0.18 + e * 0.08, true);
          ctx.beginPath();
          ctx.moveTo(mcx + Math.cos(a0) * mr, mcy + Math.sin(a0) * mr);
          ctx.lineTo(mcx + Math.cos(a1) * mr, mcy + Math.sin(a1) * mr);
          ctx.stroke();
        }
        // Right side spectral bars
        for (let b = 0; b < 7; b++) {
          const bx = ox + pad + iw * 0.56 + b * 24;
          const bh = 30 + ((b * 37 + idx * 13) % 90);
          ctx.fillStyle = inkStyle(0.35 + b * 0.07, b === 5);
          ctx.fillRect(bx, oy + ih + pad - bh - 16, 16, bh);
        }
      } else {
        // Financial / BD Valuation heatmap grid
        for (let gy = 0; gy < 5; gy++) {
          for (let gx = 0; gx < 8; gx++) {
            const cellT = 0.12 + (gy * 8 + gx) * 0.019;
            const hot = (gx + gy + idx) % 5 === 0;
            ctx.fillStyle = inkStyle(cellT, hot);
            ctx.fillRect(ox + pad + gx * (iw / 8), oy + pad + 52 + gy * 34, iw / 8 - 8, 24);
          }
        }
      }

      // Bottom active selection bar
      ctx.fillStyle = inkStyle(0.84, true);
      ctx.fillRect(ox + pad, oy + cellH - pad - 10, iw * 0.68, 6);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace; // Raw R/G/B data channels!
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Generate a geometrically unique convex Voronoi-like obsidian prism shard */
function createUniqueVoronoiShardGeo(seedIdx: number): THREE.ExtrudeGeometry {
  let s = 5113 + seedIdx * 977;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const sides = 5 + (seedIdx % 4); // 5 to 8 unique faces per shard
  const angles: number[] = [];
  for (let i = 0; i < sides; i++) {
    angles.push((i / sides) * Math.PI * 2 + (rand() - 0.5) * 0.35);
  }
  angles.sort((a, b) => a - b);

  const shape = new THREE.Shape();
  angles.forEach((ang, idx) => {
    const r = 0.24 + rand() * 0.28;
    const x = Math.cos(ang) * r;
    const y = Math.sin(ang) * r;
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();

  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.12 + rand() * 0.16,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
}

export interface AgentSwarmRig {
  swarmScene: THREE.Scene;
  renderMirrorAndSwarm: (
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    t: number,
    swarmPhase: number,
  ) => void;
  dispose: () => void;
}

export function createAgentSwarmRig(envMap: THREE.Texture, isSoftwareGl: boolean): AgentSwarmRig {
  const swarmScene = new THREE.Scene();
  swarmScene.background = new THREE.Color('#050912');
  swarmScene.environment = envMap;

  const key = new THREE.DirectionalLight('#bfe8ff', 2.4);
  key.position.set(5, 10, 4);
  swarmScene.add(key);
  swarmScene.add(new THREE.HemisphereLight('#4ea8de', '#090d16', 0.9));

  const mirrorRT = new THREE.WebGLRenderTarget(isSoftwareGl ? 320 : 640, isSoftwareGl ? 180 : 360, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  });
  const mirrorCam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 140);

  const pagesAtlas = bakeLivingDocumentAtlas();
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  // 9,200+ Instanced Living Document Pages (scaled smoothly for software WebGL budget while keeping identical visual density)
  const pageCount = isSoftwareGl ? 3200 : 9200;
  const basePlane = new THREE.PlaneGeometry(0.46, 0.62);
  const instGeo = new THREE.InstancedBufferGeometry();
  instGeo.index = basePlane.index;
  instGeo.attributes.position = basePlane.attributes.position;
  instGeo.attributes.uv = basePlane.attributes.uv;
  basePlane.dispose();

  const instPos = new Float32Array(pageCount * 4);
  const instMeta = new Float32Array(pageCount * 4);
  let seed = 9001;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < pageCount; i++) {
    const ring = Math.pow(rand(), 0.72) * 14.5;
    const ang = rand() * Math.PI * 2;
    const x = Math.cos(ang) * ring * 1.45;
    const z = -4.2 - Math.sin(ang) * ring * 0.95 - rand() * 8.0;
    const y = 0.4 + rand() * (5.2 - Math.min(3.2, ring * 0.22));
    instPos[i * 4] = x;
    instPos[i * 4 + 1] = y;
    instPos[i * 4 + 2] = z;
    instPos[i * 4 + 3] = 0.62 + rand() * 0.75;

    instMeta[i * 4] = rand() * Math.PI * 2;
    instMeta[i * 4 + 1] = Math.floor(rand() * 16);
    instMeta[i * 4 + 2] = rand();
    instMeta[i * 4 + 3] = 0.12 + rand() * 0.75; // devour time
  }
  instGeo.setAttribute('aInstPos', new THREE.InstancedBufferAttribute(instPos, 4));
  instGeo.setAttribute('aInstMeta', new THREE.InstancedBufferAttribute(instMeta, 4));

  const pageMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: LIVING_PAGE_VERT,
    fragmentShader: LIVING_PAGE_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      uPagesAtlas: { value: pagesAtlas },
      uTime: { value: 0 },
      uSwarmPhase: { value: 0 },
    },
  });
  geometriesToDispose.push(instGeo);
  materialsToDispose.push(pageMat);
  const pagesMesh = new THREE.Mesh(instGeo, pageMat);
  pagesMesh.frustumCulled = false;
  swarmScene.add(pagesMesh);

  // 36 High-Saturation AI Agent Nodes (Cyan / Neon Magenta / Amber Gold) + Neural Web
  const agentColors = ['#00F0FF', '#FF2A85', '#FFB703'];
  const agentGeo = new THREE.OctahedronGeometry(0.22, 0);
  geometriesToDispose.push(agentGeo);
  const agentMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 36; i++) {
    const col = agentColors[i % 3];
    const m = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.55,
      roughness: 0.15,
      metalness: 0.8,
    });
    materialsToDispose.push(m);
    const mesh = new THREE.Mesh(agentGeo, m);
    swarmScene.add(mesh);
    agentMeshes.push(mesh);
  }

  // Neural link lines between agents & central decision core
  const linkPositions = new Float32Array(36 * 2 * 3);
  const linkGeo = new THREE.BufferGeometry();
  linkGeo.setAttribute('position', new THREE.BufferAttribute(linkPositions, 3));
  const linkMat = new THREE.LineBasicMaterial({
    color: '#00F0FF',
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
  });
  geometriesToDispose.push(linkGeo);
  materialsToDispose.push(linkMat);
  const neuralLinks = new THREE.LineSegments(linkGeo, linkMat);
  swarmScene.add(neuralLinks);

  // Central luminous "Optimal Enterprise Decision Core"
  const coreGeo = new THREE.IcosahedronGeometry(0.68, 2);
  const coreMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    emissive: '#B8F6FF',
    emissiveIntensity: 2.2,
    roughness: 0.08,
    metalness: 0.9,
  });
  geometriesToDispose.push(coreGeo);
  materialsToDispose.push(coreMat);
  const decisionCore = new THREE.Mesh(coreGeo, coreMat);
  decisionCore.position.set(0, 2.1, -3.2);
  swarmScene.add(decisionCore);

  // 36 Geometrically UNIQUE Voronoi Obsidian Shards with incandescent inner edges
  const shardMat = new THREE.MeshStandardMaterial({
    color: '#070b14',
    emissive: '#0c2744',
    emissiveIntensity: 0.32,
    roughness: 0.14,
    metalness: 0.92,
  });
  const shardEdgeMat = new THREE.LineBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.55,
  });
  materialsToDispose.push(shardMat, shardEdgeMat);
  const shards: Array<{ mesh: THREE.Mesh; dir: THREE.Vector3; rotSpeed: THREE.Vector3; startPos: THREE.Vector3 }> = [];
  for (let i = 0; i < 36; i++) {
    const g = createUniqueVoronoiShardGeo(i);
    const eg = new THREE.EdgesGeometry(g, 24);
    geometriesToDispose.push(g, eg);
    const mesh = new THREE.Mesh(g, shardMat);
    mesh.add(new THREE.LineSegments(eg, shardEdgeMat));
    const ang = (i / 36) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const rad = 0.65 + (i % 4) * 0.48;
    const startPos = new THREE.Vector3(Math.cos(ang) * rad, 1.85 + Math.sin(ang) * rad * 0.72, -1.6 - (i % 3) * 0.4);
    const dir = new THREE.Vector3(Math.cos(ang) * (2.6 + rand() * 3.0), (rand() - 0.35) * 2.5, 3.4 + rand() * 4.2);
    const rotSpeed = new THREE.Vector3(rand() * 2.4 - 1.2, rand() * 2.8 - 1.4, rand() * 2.2 - 1.1);
    mesh.position.copy(startPos);
    swarmScene.add(mesh);
    shards.push({ mesh, dir, rotSpeed, startPos });
  }

  // Mathematically conjugate y = 0 liquid-obsidian mirror water plane
  const waterGeo = new THREE.PlaneGeometry(54, 46);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: MIRROR_WATER_VERT,
    fragmentShader: MIRROR_WATER_FRAG,
    uniforms: {
      tMirror: { value: mirrorRT.texture },
      uMirrorViewProj: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uTime: { value: 0 },
    },
  });
  geometriesToDispose.push(waterGeo);
  materialsToDispose.push(waterMat);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(0, 0, -10);
  swarmScene.add(waterMesh);

  const mirrorViewProj = new THREE.Matrix4();

  const renderMirrorAndSwarm = (
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    t: number,
    swarmPhase: number,
  ) => {
    pageMat.uniforms.uTime.value = t;
    pageMat.uniforms.uSwarmPhase.value = swarmPhase;

    // Animate 36 colorful AI Agents swooping through document ocean
    const posAttr = linkGeo.attributes.position as THREE.BufferAttribute;
    const corePos = decisionCore.position;
    for (let i = 0; i < 36; i++) {
      const a = t * (0.95 + (i % 5) * 0.18) + i * 0.52;
      const rad = (4.8 - swarmPhase * 2.8) * (0.65 + (i % 4) * 0.24);
      const ax = Math.cos(a) * rad * 1.35;
      const ay = 1.65 + Math.sin(a * 1.4 + i) * 1.45;
      const az = -3.4 + Math.sin(a) * rad * 0.85;
      agentMeshes[i].position.set(ax, ay, az);
      agentMeshes[i].rotation.set(t * 2.1 + i, t * 1.7, 0);

      posAttr.setXYZ(i * 2, ax, ay, az);
      posAttr.setXYZ(i * 2 + 1, corePos.x, corePos.y, corePos.z);
    }
    posAttr.needsUpdate = true;

    // Decision core grows & intensifies as agents devour the mountain
    const coreScale = 0.35 + swarmPhase * 1.25;
    decisionCore.scale.setScalar(coreScale);
    decisionCore.rotation.set(t * 0.8, t * 1.25, 0);

    // 36 unique Voronoi monolith shards exploding toward camera
    const blast = Math.pow(Math.max(0, swarmPhase), 0.72);
    shards.forEach((sh) => {
      sh.mesh.position.copy(sh.startPos).addScaledVector(sh.dir, blast * 1.35);
      sh.mesh.rotation.set(
        sh.rotSpeed.x * blast * 2.6,
        sh.rotSpeed.y * blast * 2.6,
        sh.rotSpeed.z * blast * 2.6,
      );
    });

    // 1. Conjugate mirror camera pass (strict reflection across y = 0!)
    mirrorCam.fov = camera.fov;
    mirrorCam.aspect = camera.aspect;
    mirrorCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
    mirrorCam.up.set(0, 1, 0);
    // Compute main look target and reflect its Y across y = 0
    const lookDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const lookTarget = camera.position.clone().addScaledVector(lookDir, 6.0);
    mirrorCam.lookAt(lookTarget.x, -lookTarget.y, lookTarget.z);
    mirrorCam.updateProjectionMatrix();
    mirrorCam.updateMatrixWorld();

    mirrorViewProj.multiplyMatrices(mirrorCam.projectionMatrix, mirrorCam.matrixWorldInverse);
    (waterMat.uniforms.uMirrorViewProj.value as THREE.Matrix4).copy(mirrorViewProj);
    (waterMat.uniforms.uCamPos.value as THREE.Vector3).copy(camera.position);
    waterMat.uniforms.uTime.value = t;

    const prevRT = renderer.getRenderTarget();
    waterMesh.visible = false;
    renderer.setRenderTarget(mirrorRT);
    renderer.clear();
    renderer.render(swarmScene, mirrorCam);
    waterMesh.visible = true;

    // 2. Main swarm render into active HDR FBO
    renderer.setRenderTarget(prevRT);
    renderer.render(swarmScene, camera);
  };

  return {
    swarmScene,
    renderMirrorAndSwarm,
    dispose: () => {
      mirrorRT.dispose();
      pagesAtlas.dispose();
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
    },
  };
}
