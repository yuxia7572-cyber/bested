import * as THREE from 'three';
import { clamp, evaluateChunkToSlot, smoothstep } from '../core/dynamics';
import type { GfxKernel } from '../core/gfx';
import { createSpatialSculptedPlaque } from '../core/type';
import { FACTS } from '../data/facts';
import { createBrushedMetalMaps } from '../kits/pbrMaterials';
import { createSculptedSoaringBird, type SculptedBirdRig } from '../kits/sculpturalModels';
import { disposeObject3D, syncSceneFog, type CinemaScene, type SceneUpdateParams } from './sceneContext';

const SKY_DOME_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.999, 1.0);
}
`;

const SKY_DOME_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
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

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  float y = clamp(uv.y, 0.0, 1.0);

  vec3 zenith  = vec3(0.04, 0.24, 0.72);
  vec3 midSky  = vec3(0.16, 0.50, 0.90);
  vec3 horizon = vec3(0.95, 0.82, 0.66);
  vec3 col = mix(horizon, midSky, smoothstep(0.02, 0.42, y));
  col = mix(col, zenith, smoothstep(0.32, 1.0, y));

  vec2 sunPos = vec2(0.18, 0.80);
  vec2 toSun = (uv - sunPos) * vec2(1.77, 1.0);
  float sunDist = length(toSun);
  float sunCore = exp(-sunDist * 14.0);
  float sunHalo = exp(-sunDist * 3.4);
  float rayAngle = atan(toSun.y, toSun.x);
  float rays = pow(0.5 + 0.5 * sin(rayAngle * 9.0 + uTime * 0.25), 3.0) * exp(-sunDist * 2.5) * 0.18;
  col += vec3(1.0, 0.92, 0.72) * (sunCore * 0.72 + sunHalo * 0.28 + rays);

  vec2 cloudUv = vec2((uv.x - 0.5) * 2.4 + uTime * 0.022, (uv.y - 0.22) * 3.2);
  float cBase = fbm(cloudUv * 1.45 + vec2(0.0, uTime * 0.008));
  float cLit  = fbm(cloudUv * 1.45 + vec2(-0.14, 0.16) + vec2(0.0, uTime * 0.008));
  float cloudMask = smoothstep(0.52, 0.78, cBase) * smoothstep(0.02, 0.20, y) * smoothstep(0.68, 0.24, y);
  float silverEdge = clamp((cBase - cLit) * 2.6 + 0.54, 0.0, 1.0);
  vec3 cloudShadow = vec3(0.38, 0.58, 0.84);
  vec3 cloudBright = vec3(1.0, 0.98, 0.94);
  col = mix(col, mix(cloudShadow, cloudBright, silverEdge), cloudMask * 0.72);

  float lowerMist = smoothstep(0.28, 0.0, y);
  col = mix(col, vec3(0.08, 0.22, 0.46), lowerMist * 0.52);

  fragColor = vec4(col, 1.0);
}
`;

/** Build a genuine 3D sculpted cumulus cloud cluster from displaced organic puffs (zero flat cards!) */
function create3DCloudClusterGeometry(seedVal: number): THREE.BufferGeometry {
  let s = seedVal;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const puffCount = 7;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  const baseGeo = new THREE.IcosahedronGeometry(1.0, 2);
  const posAttr = baseGeo.attributes.position as THREE.BufferAttribute;

  for (let p = 0; p < puffCount; p++) {
    const px = (p - (puffCount - 1) * 0.5) * 0.72 + (rand() - 0.5) * 0.35;
    const py = Math.sin((p / (puffCount - 1)) * Math.PI) * 0.45 + (rand() - 0.5) * 0.2;
    const pz = (rand() - 0.5) * 0.75;
    const rx = 0.85 + rand() * 0.55;
    const ry = 0.52 + rand() * 0.36;
    const rz = 0.78 + rand() * 0.45;

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const disp = 1.0 + 0.16 * Math.sin(vx * 3.1 + p) * Math.cos(vz * 2.7 + seedVal);
      positions.push(px + vx * rx * disp, py + vy * ry * disp, pz + vz * rz * disp);
      // Soft cumulus normal biased slightly upward so tops catch warm sunlight
      const n = new THREE.Vector3(vx / rx, (vy / ry) * 1.15 + 0.15, vz / rz).normalize();
      normals.push(n.x, n.y, n.z);
    }

    if (baseGeo.index) {
      const idxAttr = baseGeo.index;
      for (let i = 0; i < idxAttr.count; i++) {
        indices.push(vertOffset + idxAttr.getX(i));
      }
    } else {
      for (let i = 0; i < posAttr.count; i++) {
        indices.push(vertOffset + i);
      }
    }
    vertOffset += posAttr.count;
  }
  baseGeo.dispose();

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setIndex(indices);
  return merged;
}

export function createS02ClearSkyDepth(gfx: GfxKernel): CinemaScene {
  const scene = new THREE.Scene();
  const skyEnv = gfx.createGradientEnvMap(
    '#2864C8',
    '#8BC3F6',
    '#F5D2A6',
    new THREE.Vector3(-0.55, 0.72, 0.42),
    '#FFF6DF',
    1.3,
  );
  scene.environment = skyEnv;

  const camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.1, 180);
  camera.filmGauge = 36;
  camera.setFocalLength(24);

  const skyGeo = new THREE.PlaneGeometry(2, 2);
  const skyMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: SKY_DOME_VERT,
    fragmentShader: SKY_DOME_FRAG,
    uniforms: { uTime: { value: 0 } },
    depthTest: false,
    depthWrite: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  scene.add(skyMesh);

  const sunKey = new THREE.DirectionalLight('#fff6df', 2.9);
  sunKey.position.set(-10, 14, 8);
  sunKey.castShadow = true;
  const sRes = gfx.isSoftwareGl ? 512 : 1024;
  sunKey.shadow.mapSize.set(sRes, sRes);
  sunKey.shadow.camera.near = 1;
  sunKey.shadow.camera.far = 65;
  sunKey.shadow.camera.left = -18;
  sunKey.shadow.camera.right = 18;
  sunKey.shadow.camera.top = 12;
  sunKey.shadow.camera.bottom = -12;
  scene.add(sunKey);

  const skyFill = new THREE.HemisphereLight('#bfe0ff', '#f7d6b0', 1.35);
  scene.add(skyFill);

  const metalMaps = createBrushedMetalMaps(512);
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#F2CA78',
    metalness: 0.92,
    roughness: 0.2,
    normalMap: metalMaps.normalMap,
    roughnessMap: metalMaps.roughnessMap,
    emissive: '#946218',
    emissiveIntensity: 0.22,
  });

  // 1. Sculpted 3D Volumetric Cumulus Cloud Clusters flanking the aerial corridor
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#FFFDF8',
    emissive: '#89B4E6',
    emissiveIntensity: 0.22,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.88,
  });
  const cloudTemplateA = create3DCloudClusterGeometry(101);
  const cloudTemplateB = create3DCloudClusterGeometry(207);
  const clouds: Array<{ mesh: THREE.Mesh; speed: number; baseX: number }> = [];

  let seed = 1999;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 24; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const mesh = new THREE.Mesh(i % 2 === 0 ? cloudTemplateA : cloudTemplateB, cloudMat);
    const bx = side * (6.8 + rand() * 14.0);
    const by = -3.4 + rand() * 5.2;
    const bz = -i * 2.15 + 3.0;
    const sc = 1.15 + rand() * 1.65;
    mesh.position.set(bx, by, bz);
    mesh.scale.set(sc * 1.35, sc * 0.72, sc);
    mesh.rotation.y = rand() * Math.PI * 2;
    scene.add(mesh);
    clouds.push({ mesh, speed: 0.15 + rand() * 0.18, baseX: bx });
  }

  // 2. 16 Genuine Parametric Feathered Soaring Birds flying along independent 3D Frenet spline trajectories
  const birds: Array<{
    rig: SculptedBirdRig;
    curve: THREE.CatmullRomCurve3;
    tOffset: number;
    tRate: number;
    speed: number;
    phase: number;
  }> = [];

  const upVec = new THREE.Vector3(0, 1, 0);
  const fwdVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const orthoUp = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();

  for (let i = 0; i < 16; i++) {
    const isSunlit = i % 4 === 0;
    const rig = createSculptedSoaringBird(
      isSunlit
        ? { color: '#FFFDF8', emissive: '#D8ECFF', emissiveIntensity: 0.35, roughness: 0.3 }
        : { color: '#0C1F3C', emissive: '#071429', emissiveIntensity: 0.32, roughness: 0.42 },
    );
    const sc = 1.02 + (i % 4) * 0.22;
    rig.root.scale.setScalar(sc);

    const flock = i < 8 ? -1 : 1;
    const rank = i % 8;
    const yBase = 1.85 + Math.abs(rank - 3.5) * 0.38 + rand() * 0.9;
    const startX = flock * (2.4 + rank * 1.15);
    const endX = flock * (1.2 + rank * 0.75) - flock * 4.8;
    const zStart = 2.0 - rank * 2.4;
    const zEnd = -36.0 - rank * 1.8;

    const pts = [
      new THREE.Vector3(startX, yBase, zStart),
      new THREE.Vector3(startX - flock * 1.8, yBase + 0.85, (zStart + zEnd) * 0.33),
      new THREE.Vector3(endX + flock * 1.4, yBase - 0.35, (zStart + zEnd) * 0.68),
      new THREE.Vector3(endX, yBase + 1.1, zEnd),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    scene.add(rig.root);

    birds.push({
      rig,
      curve,
      tOffset: rand() * 0.18,
      tRate: 0.042 + rand() * 0.018,
      speed: 5.0 + rand() * 1.8,
      phase: rand() * Math.PI * 2,
    });
  }

  // 3. Sweeping Sculpted 24K Gold Trajectory Spine guiding through 27 years of depth
  const spinePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const z = THREE.MathUtils.lerp(1.5, -36.0, u);
    const x = Math.sin(u * Math.PI * 2.1) * 1.9;
    const y = -0.35 + Math.cos(u * Math.PI * 1.4) * 0.35;
    spinePts.push(new THREE.Vector3(x, y, z));
  }
  const spineCurve = new THREE.CatmullRomCurve3(spinePts);
  const spineRibbon = new THREE.Mesh(
    new THREE.TubeGeometry(spineCurve, 120, 0.048, 10, false),
    goldMat,
  );
  scene.add(spineRibbon);

  // 4. Sculpted Gold Milestone Monuments
  const milestones = [
    { text: '1999  创校启航', z: -4.8, x: -2.0, y: 1.05 },
    { text: `2002  医药EMBA ${FACTS.scale.pharmaEmbaBatches}期`, z: -13.8, x: 2.15, y: 1.25 },
    { text: `2016  器械EMBA ${FACTS.scale.medtechEmbaBatches}期`, z: -23.2, x: -2.05, y: 1.18 },
    { text: `${FACTS.scale.batchesTotal} 期 · ${FACTS.scale.summitsHeld}届千人峰会`, z: -33.0, x: 0.0, y: 1.32 },
  ];
  const plaques = milestones.map((ms) => {
    const p = createSpatialSculptedPlaque(
      {
        text: ms.text,
        size: 66,
        font: 'F1',
        color: '#FFF9EB',
        sculpt: 'bevel_gold',
      },
      2.15,
    );
    p.group.position.set(ms.x, ms.y, ms.z);

    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.024, 12, 48, Math.PI * 0.72),
      goldMat,
    );
    haloRing.rotation.z = Math.PI * 1.14;
    haloRing.position.set(0, -0.42, -0.08);
    p.group.add(haloRing);

    scene.add(p.group);
    return p;
  });

  return {
    id: 'S02',
    getCameraRange: () => ({ near: 0.1, far: 180 }),
    render({ t, width, height, profile, sfx, gfx: g }: SceneUpdateParams) {
      syncSceneFog(scene, profile);
      skyMat.uniforms.uTime.value = t;
      camera.aspect = width / Math.max(1, height);

      // Continuous full-duration aerial dolly (ZERO freeze past 6.8s!)
      const pull = clamp(t / profile.durationSec, 0, 1);
      const easePull = pull * pull * (3 - 2 * pull);
      const camZ = THREE.MathUtils.lerp(2.4, -27.5, easePull);
      camera.position.set(Math.sin(t * 0.42) * 0.55, 1.12 + easePull * 0.52, camZ);
      camera.lookAt(Math.sin(t * 0.28) * 0.35, 0.85, camZ - 14.5);
      camera.updateProjectionMatrix();

      // Gentle cloud drift
      clouds.forEach((c) => {
        c.mesh.position.x = c.baseX + Math.sin(t * 0.14 + c.speed * 10) * 0.45;
      });

      // Frenet tangent orientation along each bird's true 3D flight spline (beak faces forward +Z!)
      birds.forEach((b) => {
        const u = clamp(b.tOffset + t * b.tRate, 0, 0.99);
        const pos = b.curve.getPointAt(u);
        const tan = b.curve.getTangentAt(u).normalize();
        const prevTan = b.curve.getTangentAt(Math.max(0, u - 0.02)).normalize();
        const turnDelta = (tan.x - prevTan.x) * 14.0;

        fwdVec.copy(tan);
        rightVec.crossVectors(upVec, fwdVec);
        if (rightVec.lengthSq() < 1e-5) rightVec.set(1, 0, 0);
        rightVec.normalize();
        orthoUp.crossVectors(fwdVec, rightVec).normalize();

        // Construct Frenet rotation matrix with +Z = forward tangent, +X = right wing
        rotMat.makeBasis(rightVec, orthoUp, fwdVec);
        b.rig.root.position.copy(pos);
        b.rig.root.quaternion.setFromRotationMatrix(rotMat);
        b.rig.root.rotateZ(clamp(-turnDelta * 0.45, -0.45, 0.45));
        b.rig.updateFlap(t, b.phase, b.speed);
      });

      g.renderer.render(scene, camera);

      if (t > 0.25) sfx.cueOnce('S02_whoosh', 'air_whoosh', 0, 0.85);
      if (t > 1.2) sfx.cueOnce('S02_m1', 'slot_tick', 0, 0.8);
      if (t > 2.6) sfx.cueOnce('S02_m2', 'slot_tick', 1, 0.85);
      if (t > 4.0) sfx.cueOnce('S02_m3', 'slot_tick', 2, 0.9);
      if (t > 5.6) sfx.cueOnce('S02_m4', 'slot_tick', 3, 0.95);
    },
    renderOverlay({ t, overlay }: SceneUpdateParams) {
      const cTop = evaluateChunkToSlot(t, 5.2, 960, 700, 960, 748, 'precision');
      if (cTop.alpha > 0.01) {
        overlay.drawBlock(
          {
            id: 'S02_generalist',
            text: '告别泛泛而谈的通识商学  ·  拒绝隔靴搔痒',
            x: cTop.x,
            y: cTop.y,
            size: 32,
            font: 'F3',
            color: '#FFFDF7',
            alpha: cTop.alpha * (1 - smoothstep(6.7, 7.3, t) * 0.18),
            blur: cTop.blur,
            scaleX: cTop.scaleX,
            scaleY: cTop.scaleY,
          },
          t,
        );
      }

      const cHero = evaluateChunkToSlot(t, 6.05, 960, 895, 960, 845, 'precision');
      if (cHero.alpha > 0.01) {
        overlay.drawBlock(
          {
            id: 'S02_winner',
            text: `商帅 ${FACTS.brand.yearsDeep} 年 · 只深耕大健康单一垂直产业链`,
            x: cHero.x,
            y: cHero.y,
            size: 46,
            font: 'F2',
            color: '#FFFDF7',
            sculpt: 'bevel_gold',
            emblem: 'shield',
            emblemColor: '#F5CE74',
            alpha: cHero.alpha,
            blur: cHero.blur,
            scaleX: cHero.scaleX,
            scaleY: cHero.scaleY,
          },
          t,
        );
      }
    },
    dispose() {
      plaques.forEach((p) => p.dispose());
      birds.forEach((b) => b.rig.dispose());
      cloudTemplateA.dispose();
      cloudTemplateB.dispose();
      metalMaps.dispose();
      skyEnv.dispose();
      disposeObject3D(scene);
    },
  };
}
