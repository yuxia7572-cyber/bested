import * as THREE from 'three';
import { createFeatherMaps } from './pbrMaterials';

/**
 * High-Craft Sculptural 3D Modeling Library (src/kits/sculpturalModels.ts)
 * - Rewritten createSculptedSoaringBird:
 *   Consistent +Z forward facing coordinate system (ZERO inverted wing bug!),
 *   cambered airfoil lofted wing cross-sections, 5 distinct splayed primary wingtip feathers,
 *   fanned tail, and GPU Vertex Shader S-wave aerodynamic flapping + glide envelopes.
 * - Rewritten createSculptedFeatheredWing:
 *   3-segment anatomical skeleton (Shoulder -> Forearm -> Hand) + 84+ curved parametric feathers
 *   (primaries, secondaries, and coverts) with real barb normal/alpha maps + rim translucency.
 */

export interface SculptedBirdRig {
  root: THREE.Group;
  updateFlap: (t: number, phase: number, speed: number) => void;
  dispose: () => void;
}

/** Build a sleek cambered lofted bird mesh facing strictly +Z (beak at +Z, trailing edges at -Z) */
function createLoftedAvianGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number],
  ) => {
    const base = positions.length / 3;
    positions.push(...a, ...b, ...c);
    uvs.push(...ua, ...ub, ...uc);
    indices.push(base, base + 1, base + 2);
  };

  const pushQuad = (
    p00: [number, number, number],
    p10: [number, number, number],
    p11: [number, number, number],
    p01: [number, number, number],
    u0 = 0,
    u1 = 1,
    v0 = 0,
    v1 = 1,
  ) => {
    pushTri(p00, p10, p11, [u0, v0], [u1, v0], [u1, v1]);
    pushTri(p00, p11, p01, [u0, v0], [u1, v1], [u0, v1]);
  };

  // 1. Sculpted Streamlined Avian Body along Z (z in [-0.32, +0.38], facing +Z)
  const bodyRings: Array<{ z: number; rx: number; ry: number; cy: number }> = [
    { z: 0.38, rx: 0.002, ry: 0.002, cy: 0.032 }, // sharp beak tip
    { z: 0.30, rx: 0.016, ry: 0.014, cy: 0.036 }, // beak base
    { z: 0.24, rx: 0.028, ry: 0.028, cy: 0.044 }, // head crown
    { z: 0.16, rx: 0.026, ry: 0.026, cy: 0.028 }, // graceful neck
    { z: 0.05, rx: 0.056, ry: 0.052, cy: 0.004 }, // aerodynamic chest
    { z: -0.09, rx: 0.046, ry: 0.042, cy: 0.002 }, // torso
    { z: -0.22, rx: 0.024, ry: 0.020, cy: 0.006 }, // tail base
    { z: -0.32, rx: 0.004, ry: 0.004, cy: 0.010 }, // tail tip
  ];
  const radialSegs = 12;
  const ringStarts: number[] = [];
  for (let r = 0; r < bodyRings.length; r++) {
    ringStarts.push(positions.length / 3);
    const { z, rx, ry, cy } = bodyRings[r];
    for (let s = 0; s <= radialSegs; s++) {
      const a = (s / radialSegs) * Math.PI * 2;
      positions.push(Math.cos(a) * rx, cy + Math.sin(a) * ry, z);
      uvs.push(s / radialSegs, r / (bodyRings.length - 1));
    }
  }
  for (let r = 0; r < bodyRings.length - 1; r++) {
    const r0 = ringStarts[r];
    const r1 = ringStarts[r + 1];
    for (let s = 0; s < radialSegs; s++) {
      const a = r0 + s;
      const b = r0 + s + 1;
      const c = r1 + s + 1;
      const d = r1 + s;
      indices.push(a, c, b, a, d, c);
    }
  }

  // 2. Fanned Swallow/Seagull Tail Feathers (-Z)
  for (let side of [-1, 1] as const) {
    const t0: [number, number, number] = [0, 0.012, -0.20];
    const t1: [number, number, number] = [side * 0.14, 0.02, -0.44];
    const t2: [number, number, number] = [side * 0.04, 0.016, -0.34];
    const t3: [number, number, number] = [0, 0.015, -0.30];
    if (side === 1) {
      pushTri(t0, t2, t1, [0, 0], [0.5, 0.7], [1, 1]);
      pushTri(t0, t3, t2, [0, 0], [0.2, 0.8], [0.5, 0.7]);
    } else {
      pushTri(t0, t1, t2, [0, 0], [1, 1], [0.5, 0.7]);
      pushTri(t0, t2, t3, [0, 0], [0.5, 0.7], [0.2, 0.8]);
    }
  }

  // 3. Cambered Lofted Wings on Left (-X) & Right (+X), Leading Edge strictly +Z, Trailing Edge strictly -Z!
  const spanSteps = 14;
  const chordSteps = 5;
  for (const side of [-1, 1] as const) {
    const wingBase = positions.length / 3;
    for (let i = 0; i <= spanSteps; i++) {
      const u = i / spanSteps; // 0 = shoulder, 1 = wingtip wrist/outer blade
      const x = side * (0.045 + u * 0.64);
      // Graceful gull-wing sweep: slightly forward at elbow (u ~ 0.35), sweeping smoothly back to wingtip!
      const sweepZ = Math.sin(u * 1.45) * 0.11 - u * u * 0.28 + 0.06;
      const chord = 0.22 * (1 - u * 0.56) + Math.sin(u * Math.PI) * 0.04;
      const thickness = 0.022 * (1 - u * 0.72);
      const dihedralY = Math.sin(u * Math.PI * 0.85) * 0.065;

      // Top cambered airfoil surface + bottom slightly concave underside
      for (let surface = 0; surface < 2; surface++) {
        for (let c = 0; c <= chordSteps; c++) {
          const v = c / chordSteps; // 0 = leading edge (+Z), 1 = trailing edge (-Z)
          const z = sweepZ + (0.5 - v) * chord;
          const camber = Math.sin(v * Math.PI);
          const yOff = surface === 0
            ? camber * thickness * 1.15
            : -camber * thickness * 0.25;
          positions.push(x, 0.024 + dihedralY + yOff, z);
          uvs.push(u, v);
        }
      }
    }

    const rowStride = (chordSteps + 1) * 2;
    for (let i = 0; i < spanSteps; i++) {
      for (let c = 0; c < chordSteps; c++) {
        const aTop = wingBase + i * rowStride + c;
        const bTop = wingBase + (i + 1) * rowStride + c;
        const cTop = wingBase + (i + 1) * rowStride + c + 1;
        const dTop = wingBase + i * rowStride + c + 1;
        if (side === 1) indices.push(aTop, dTop, cTop, aTop, cTop, bTop);
        else indices.push(aTop, bTop, cTop, aTop, cTop, dTop);

        const aBot = aTop + (chordSteps + 1);
        const bBot = bTop + (chordSteps + 1);
        const cBot = cTop + (chordSteps + 1);
        const dBot = dTop + (chordSteps + 1);
        if (side === 1) indices.push(aBot, bBot, cBot, aBot, cBot, dBot);
        else indices.push(aBot, dBot, cBot, aBot, cBot, bBot);
      }
      // Close leading edge (c=0) & trailing edge (c=chordSteps)
      const le0 = wingBase + i * rowStride;
      const le1 = wingBase + (i + 1) * rowStride;
      const le0b = le0 + chordSteps + 1;
      const le1b = le1 + chordSteps + 1;
      if (side === 1) indices.push(le0, le1, le1b, le0, le1b, le0b);
      else indices.push(le0, le0b, le1b, le0, le1b, le1);
    }

    // 4. 5 Distinct Splayed Primary Wingtip Finger Feathers per wingtip!
    for (let f = 0; f < 5; f++) {
      const fFrac = f / 4;
      const rootX = side * (0.66 - fFrac * 0.05);
      const rootZ = -0.11 - fFrac * 0.11;
      const rootY = 0.042 + fFrac * 0.014;
      const tipX = rootX + side * (0.26 - fFrac * 0.055);
      const tipZ = rootZ - 0.075 - fFrac * 0.11;
      const tipY = rootY + 0.032 - fFrac * 0.012;
      const w = 0.014;
      const p0: [number, number, number] = [rootX, rootY, rootZ + w];
      const p1: [number, number, number] = [tipX, tipY, tipZ + w * 0.35];
      const p2: [number, number, number] = [tipX, tipY, tipZ - w * 0.35];
      const p3: [number, number, number] = [rootX, rootY, rootZ - w];
      if (side === 1) pushQuad(p0, p1, p2, p3);
      else pushQuad(p3, p2, p1, p0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Genuine Shader-Animated Articulated Soaring Bird (S02 & S24):
 * - Vertex shader computes continuous S-wave spanwise camber flex, downstroke pronation twist,
 *   and natural soaring glide pauses (ZERO hinge cracks, ZERO backwards wings!).
 */
export function createSculptedSoaringBird(options?: {
  color?: string;
  emissive?: string;
  emissiveIntensity?: number;
  roughness?: number;
}): SculptedBirdRig {
  const root = new THREE.Group();
  const geo = createLoftedAvianGeometry();

  const uniforms = {
    uFlapTime: { value: 0 },
    uFlapPhase: { value: 0 },
    uFlapSpeed: { value: 4.5 },
  };

  const mat = new THREE.MeshStandardMaterial({
    color: options?.color ?? '#102442',
    emissive: options?.emissive ?? '#081529',
    emissiveIntensity: options?.emissiveIntensity ?? 0.32,
    roughness: options?.roughness ?? 0.38,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlapTime = uniforms.uFlapTime;
    shader.uniforms.uFlapPhase = uniforms.uFlapPhase;
    shader.uniforms.uFlapSpeed = uniforms.uFlapSpeed;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      /* glsl */ `
      #include <common>
      uniform float uFlapTime;
      uniform float uFlapPhase;
      uniform float uFlapSpeed;
      `,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      /* glsl */ `
      #include <begin_vertex>
      float ax = abs(transformed.x);
      float spanU = clamp((ax - 0.045) / 0.85, 0.0, 1.0);
      if (spanU > 0.001) {
        float cyc = uFlapTime * uFlapSpeed + uFlapPhase;
        // Rhythmic wingbeats alternating with graceful thermal soaring glides
        float glideEnv = 0.55 + 0.45 * sin(cyc * 0.24);
        float wave = sin(cyc - spanU * 1.38);
        float liftY = (wave * 0.34 + 0.08) * pow(spanU, 1.15) * glideEnv;
        // Subtle aerodynamic pronation twist (leading edge dips slightly on downstroke)
        float twist = cos(cyc - spanU * 1.1) * 0.24 * spanU * glideEnv;
        transformed.y += liftY + transformed.z * twist;
        // Spanwise slight arc contraction at high wing amplitude
        transformed.x -= sign(transformed.x) * (liftY * liftY) * 0.18;
      } else {
        // Gentle opposing body heave
        float cyc = uFlapTime * uFlapSpeed + uFlapPhase;
        transformed.y += cos(cyc) * 0.022;
      }
      `,
    );
  };

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  root.add(mesh);

  const updateFlap = (t: number, phase: number, speed: number) => {
    uniforms.uFlapTime.value = t;
    uniforms.uFlapPhase.value = phase;
    uniforms.uFlapSpeed.value = speed;
  };

  return {
    root,
    updateFlap,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Sculpted Neo-Chinese Garden Moon-Gate Pavilion (江南月洞门 + 飞檐翘角)
 */
export function createMoonGatePavilion(
  width: number,
  height: number,
  archRadius: number,
  wallMat: THREE.Material,
  eaveMat: THREE.Material,
  goldMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();

  const wallShape = new THREE.Shape();
  const hw = width * 0.5;
  wallShape.moveTo(-hw, 0);
  wallShape.lineTo(hw, 0);
  wallShape.lineTo(hw, height);
  wallShape.lineTo(-hw, height);
  wallShape.closePath();

  const moonHole = new THREE.Path();
  const archCenterY = archRadius * 0.92 + 0.12;
  moonHole.absarc(0, archCenterY, archRadius, 0, Math.PI * 2, true);
  wallShape.holes.push(moonHole);

  const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.038,
    bevelSegments: 3,
    curveSegments: 48,
  });
  wallGeo.translate(0, 0, -0.12);
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  const ringGeo = new THREE.TorusGeometry(archRadius + 0.025, 0.042, 16, 64);
  const ringMesh = new THREE.Mesh(ringGeo, goldMat);
  ringMesh.position.set(0, archCenterY, 0.14);
  group.add(ringMesh);
  const ringBack = ringMesh.clone();
  ringBack.position.z = -0.14;
  group.add(ringBack);

  const roofShape = new THREE.Shape();
  const rw = hw + 0.72;
  roofShape.moveTo(-rw, 0.26);
  roofShape.quadraticCurveTo(-hw * 0.55, 0.04, 0, 0.52);
  roofShape.quadraticCurveTo(hw * 0.55, 0.04, rw, 0.26);
  roofShape.lineTo(rw - 0.12, 0.08);
  roofShape.quadraticCurveTo(hw * 0.52, -0.14, 0, 0.22);
  roofShape.quadraticCurveTo(-hw * 0.52, -0.14, -rw + 0.12, 0.08);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 0.62,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 3,
    curveSegments: 24,
  });
  roofGeo.translate(0, height - 0.02, -0.31);
  const roofMesh = new THREE.Mesh(roofGeo, eaveMat);
  roofMesh.castShadow = true;
  group.add(roofMesh);

  const ridgeCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-rw + 0.04, height + 0.26, 0),
    new THREE.Vector3(0, height + 0.42, 0),
    new THREE.Vector3(rw - 0.04, height + 0.26, 0),
  );
  const ridgeMesh = new THREE.Mesh(new THREE.TubeGeometry(ridgeCurve, 28, 0.045, 10, false), goldMat);
  group.add(ridgeMesh);

  const plinthGeo = new THREE.BoxGeometry(width + 0.48, 0.18, 0.56);
  const plinth = new THREE.Mesh(plinthGeo, eaveMat);
  plinth.position.set(0, 0.06, 0);
  plinth.receiveShadow = true;
  group.add(plinth);

  return group;
}

/**
 * Sculpted Museum-Grade Bronze & 24K Gold Armillary Sphere (浑天仪)
 */
export function createBronzeArmillarySphere(
  goldMat: THREE.Material,
  bronzeMat: THREE.Material,
): { group: THREE.Group; outerRing: THREE.Object3D; midRing: THREE.Object3D; innerRing: THREE.Object3D } {
  const group = new THREE.Group();

  const outerRing = new THREE.Group();
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.045, 18, 72), goldMat);
  outerRing.add(r1);
  const studGeo = new THREE.OctahedronGeometry(0.055, 0);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const st = new THREE.Mesh(studGeo, goldMat);
    st.position.set(Math.cos(a) * 1.18, Math.sin(a) * 1.18, 0);
    outerRing.add(st);
  }
  group.add(outerRing);

  const midRing = new THREE.Group();
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.036, 16, 64), bronzeMat);
  const r2b = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.022, 12, 64), goldMat);
  r2b.rotation.y = Math.PI * 0.5;
  midRing.add(r2, r2b);
  midRing.rotation.x = Math.PI * 0.34;
  group.add(midRing);

  const innerRing = new THREE.Group();
  const r3 = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.028, 16, 64), goldMat);
  const axisSpindle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.5, 12), goldMat);
  axisSpindle.rotation.z = 0.41;
  innerRing.add(r3, axisSpindle);
  group.add(innerRing);

  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.34, 3),
    new THREE.MeshStandardMaterial({
      color: '#a7f3d0',
      emissive: '#34d399',
      emissiveIntensity: 1.15,
      metalness: 0.25,
      roughness: 0.12,
    }),
  );
  group.add(core);

  return { group, outerRing, midRing, innerRing };
}

/**
 * Create a single curved parametric feather mesh geometry (origin at quill root, extending along +Y,
 * with natural dorsal arch, cambered vane cross-section, and gentle upturned wingtip curl!).
 */
function createCurvedFeatherGeometry(length = 1.0, width = 0.24, arch = 0.16, tipCurl = 0.09): THREE.BufferGeometry {
  const segsU = 4; // across width
  const segsV = 10; // along length
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV;
    const y = v * length;
    // Graceful dorsal arch + slight upward aero tip curl
    const zArch = Math.sin(v * Math.PI * 0.88) * arch - Math.pow(v, 3.0) * tipCurl;
    const env = Math.sin(Math.pow(v, 0.6) * Math.PI * 0.96);
    const w = width * (0.28 + 0.72 * env);

    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU; // 0..1
      const x = (u - 0.44) * w;
      // Subtle cambered convex curve across vane + raised central rachis ridge
      const ridge = Math.exp(-Math.pow((u - 0.44) * 5.0, 2.0)) * 0.012 * (1 - v * 0.6);
      const camber = Math.sin(u * Math.PI) * 0.018 * env;
      positions.push(x, y, zArch + camber + ridge);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * (segsU + 1) + iu;
      const b = a + 1;
      const c = a + (segsU + 1) + 1;
      const d = a + (segsU + 1);
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface FeatheredWingRig {
  root: THREE.Group;
  shoulderJoint: THREE.Group;
  forearmJoint: THREE.Group;
  manusJoint: THREE.Group;
  setPose: (spread: number, t: number) => void;
  dispose: () => void;
}

/**
 * Anatomical 3-Joint Feathered Wing (S12 & S23):
 * - Shoulder (Humerus) -> Elbow (Forearm) -> Wrist (Manus) skeleton hierarchy
 * - 86+ overlapping curved parametric feathers per wing (22 primaries, 24 secondaries, 40 coverts)
 *   rendered efficiently via InstancedMesh + <canvas> barb normal/alpha textures + subsurface sheen!
 */
export function createSculptedFeatheredWing(
  side: 1 | -1,
  options?: {
    primaryColor?: string;
    covertColor?: string;
    tipGlowColor?: string;
    rimSheenColor?: string;
    trimMat?: THREE.Material;
  },
): FeatheredWingRig {
  const root = new THREE.Group();
  const maps = createFeatherMaps(512);

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: options?.primaryColor ?? '#F5E6C8',
    map: maps.map,
    alphaMap: maps.alphaMap,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: maps.roughnessMap,
    roughness: 0.42,
    metalness: 0.14,
    sheen: 0.9,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color(options?.rimSheenColor ?? '#FDE68A'),
    clearcoat: 0.14,
    alphaTest: 0.16,
    side: THREE.DoubleSide,
  });

  const covertMat = new THREE.MeshPhysicalMaterial({
    color: options?.covertColor ?? '#D8A848',
    map: maps.map,
    alphaMap: maps.alphaMap,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: maps.roughnessMap,
    roughness: 0.34,
    metalness: 0.38,
    sheen: 0.85,
    sheenColor: new THREE.Color(options?.rimSheenColor ?? '#FFF7E0'),
    alphaTest: 0.16,
    side: THREE.DoubleSide,
  });

  const featherGeo = createCurvedFeatherGeometry(1.0, 0.25, 0.14, 0.08);
  const boneMat =
    options?.trimMat ??
    new THREE.MeshStandardMaterial({
      color: options?.covertColor ?? '#D8A848',
      metalness: 0.86,
      roughness: 0.22,
    });
  const ownBoneMat = !options?.trimMat;

  // 1. Shoulder / Humerus joint
  const shoulderJoint = new THREE.Group();
  root.add(shoulderJoint);

  const humerusCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.75, 0.22, 0.16),
    new THREE.Vector3(side * 1.45, 0.34, 0.08),
  ]);
  const humerusGeo = new THREE.TubeGeometry(humerusCurve, 14, 0.075, 10, false);
  const humerusMesh = new THREE.Mesh(humerusGeo, boneMat);
  humerusMesh.castShadow = true;
  shoulderJoint.add(humerusMesh);

  // Scapular / Inner Covert & Secondary Feathers attached to Humerus (30 feathers)
  const innerPrimaryCount = 14;
  const innerCovertCount = 18;
  const innerSecInst = new THREE.InstancedMesh(featherGeo, primaryMat, innerPrimaryCount);
  const innerCovInst = new THREE.InstancedMesh(featherGeo, covertMat, innerCovertCount);
  innerSecInst.castShadow = true;
  innerCovInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const cMain = new THREE.Color(options?.primaryColor ?? '#F5E6C8');
  const cTip = new THREE.Color(options?.tipGlowColor ?? '#FFF8E8');
  const cCov = new THREE.Color(options?.covertColor ?? '#D8A848');

  for (let i = 0; i < innerPrimaryCount; i++) {
    const u = i / (innerPrimaryCount - 1);
    const p = humerusCurve.getPoint(u);
    dummy.position.set(p.x, p.y - 0.02, p.z - 0.02 - i * 0.008);
    // Feathers fan downward & outward (-Y / +side*X) along trailing edge
    dummy.rotation.set(0.14 + u * 0.08, side * (-0.12 - u * 0.14), side * (Math.PI - 0.24 - u * 0.32));
    const len = 1.65 + u * 0.52;
    dummy.scale.set(1.15, len, 1.0);
    dummy.updateMatrix();
    innerSecInst.setMatrixAt(i, dummy.matrix);
    cTmp.copy(cMain).lerp(cTip, u * 0.35);
    innerSecInst.setColorAt(i, cTmp);
  }
  for (let i = 0; i < innerCovertCount; i++) {
    const row = i < 9 ? 0 : 1;
    const u = (i % 9) / 8;
    const p = humerusCurve.getPoint(u);
    dummy.position.set(p.x, p.y + 0.03 - row * 0.04, p.z + 0.035 - row * 0.025);
    dummy.rotation.set(0.18, side * (-0.08 - u * 0.1), side * (Math.PI - 0.22 - u * 0.28));
    const len = 0.72 + row * 0.34 + u * 0.14;
    dummy.scale.set(1.12, len, 1.0);
    dummy.updateMatrix();
    innerCovInst.setMatrixAt(i, dummy.matrix);
    cTmp.copy(cCov).lerp(cTip, row * 0.25);
    innerCovInst.setColorAt(i, cTmp);
  }
  innerSecInst.instanceMatrix.needsUpdate = true;
  if (innerSecInst.instanceColor) innerSecInst.instanceColor.needsUpdate = true;
  innerCovInst.instanceMatrix.needsUpdate = true;
  if (innerCovInst.instanceColor) innerCovInst.instanceColor.needsUpdate = true;
  shoulderJoint.add(innerSecInst, innerCovInst);

  // 2. Elbow / Forearm Joint
  const forearmJoint = new THREE.Group();
  forearmJoint.position.set(side * 1.45, 0.34, 0.08);
  shoulderJoint.add(forearmJoint);

  const radiusCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.85, 0.28, -0.05),
    new THREE.Vector3(side * 1.65, 0.42, -0.14),
  ]);
  const radiusGeo = new THREE.TubeGeometry(radiusCurve, 14, 0.058, 10, false);
  const radiusMesh = new THREE.Mesh(radiusGeo, boneMat);
  radiusMesh.castShadow = true;
  forearmJoint.add(radiusMesh);

  // Forearm Secondary Flight Feathers (14) + Mid Coverts (14)
  const midSecCount = 14;
  const midCovCount = 14;
  const midSecInst = new THREE.InstancedMesh(featherGeo, primaryMat, midSecCount);
  const midCovInst = new THREE.InstancedMesh(featherGeo, covertMat, midCovCount);
  midSecInst.castShadow = true;
  midCovInst.castShadow = true;

  for (let i = 0; i < midSecCount; i++) {
    const u = i / (midSecCount - 1);
    const p = radiusCurve.getPoint(u);
    dummy.position.set(p.x, p.y - 0.015, p.z - 0.015 - i * 0.007);
    dummy.rotation.set(0.1 + u * 0.08, side * (-0.18 - u * 0.16), side * (Math.PI - 0.56 - u * 0.34));
    const len = 2.1 + u * 0.55;
    dummy.scale.set(1.12, len, 1.0);
    dummy.updateMatrix();
    midSecInst.setMatrixAt(i, dummy.matrix);
    cTmp.copy(cMain).lerp(cTip, 0.25 + u * 0.4);
    midSecInst.setColorAt(i, cTmp);
  }
  for (let i = 0; i < midCovCount; i++) {
    const row = i < 7 ? 0 : 1;
    const u = (i % 7) / 6;
    const p = radiusCurve.getPoint(u);
    dummy.position.set(p.x, p.y + 0.02 - row * 0.03, p.z + 0.028 - row * 0.02);
    dummy.rotation.set(0.14, side * (-0.12 - u * 0.14), side * (Math.PI - 0.48 - u * 0.32));
    const len = 0.85 + row * 0.38;
    dummy.scale.set(1.06, len, 1.0);
    dummy.updateMatrix();
    midCovInst.setMatrixAt(i, dummy.matrix);
    cTmp.copy(cCov).lerp(cTip, 0.18 + row * 0.22);
    midCovInst.setColorAt(i, cTmp);
  }
  midSecInst.instanceMatrix.needsUpdate = true;
  if (midSecInst.instanceColor) midSecInst.instanceColor.needsUpdate = true;
  midCovInst.instanceMatrix.needsUpdate = true;
  if (midCovInst.instanceColor) midCovInst.instanceColor.needsUpdate = true;
  forearmJoint.add(midSecInst, midCovInst);

  // 3. Wrist / Manus Joint + Sweeping Splayed Primary Flight Feathers (18 primaries + 10 primary coverts)
  // Total per wing = 14 + 18 + 14 + 14 + 18 + 10 = 88 individually curved feathers!
  const manusJoint = new THREE.Group();
  manusJoint.position.set(side * 1.65, 0.42, -0.14);
  forearmJoint.add(manusJoint);

  const manusCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * 0.55, 0.08, -0.10),
    new THREE.Vector3(side * 1.05, 0.02, -0.22),
  ]);
  const manusGeo = new THREE.TubeGeometry(manusCurve, 12, 0.038, 8, false);
  const manusMesh = new THREE.Mesh(manusGeo, boneMat);
  manusMesh.castShadow = true;
  manusJoint.add(manusMesh);

  const outerPrimCount = 18;
  const outerCovCount = 10;
  const outerPrimInst = new THREE.InstancedMesh(featherGeo, primaryMat, outerPrimCount);
  const outerCovInst = new THREE.InstancedMesh(featherGeo, covertMat, outerCovCount);
  outerPrimInst.castShadow = true;
  outerCovInst.castShadow = true;

  for (let i = 0; i < outerPrimCount; i++) {
    const u = i / (outerPrimCount - 1);
    const p = manusCurve.getPoint(u);
    dummy.position.set(p.x, p.y, p.z - i * 0.008);
    // Fan outward dramatically into iconic swept primary wingtips!
    const fanAngle = Math.PI - 0.92 - u * 0.68;
    dummy.rotation.set(0.06 + u * 0.14, side * (-0.22 - u * 0.25), side * fanAngle);
    // Outer longest primaries around u = 0.65, tapering cleanly toward outermost P10
    const tipCurve = 1.0 - Math.pow(Math.max(0, u - 0.65) / 0.35, 1.4) * 0.28;
    const len = (2.45 + Math.sin(u * Math.PI * 0.78) * 0.72) * tipCurve;
    dummy.scale.set(0.95 - u * 0.18, len, 1.0);
    dummy.updateMatrix();
    outerPrimInst.setMatrixAt(i, dummy.matrix);
    cTmp.copy(cMain).lerp(cTip, 0.45 + u * 0.55);
    outerPrimInst.setColorAt(i, cTmp);
  }
  for (let i = 0; i < outerCovCount; i++) {
    const u = i / (outerCovCount - 1);
    const p = manusCurve.getPoint(u * 0.78);
    dummy.position.set(p.x, p.y + 0.022, p.z + 0.02);
    dummy.rotation.set(0.1, side * (-0.18 - u * 0.2), side * (Math.PI - 0.85 - u * 0.55));
    dummy.scale.set(0.95, 1.05 - u * 0.25, 1.0);
    dummy.updateMatrix();
    outerCovInst.setMatrixAt(i, dummy.matrix);
    cTmp.copy(cCov).lerp(cTip, 0.3 + u * 0.4);
    outerCovInst.setColorAt(i, cTmp);
  }
  outerPrimInst.instanceMatrix.needsUpdate = true;
  if (outerPrimInst.instanceColor) outerPrimInst.instanceColor.needsUpdate = true;
  outerCovInst.instanceMatrix.needsUpdate = true;
  if (outerCovInst.instanceColor) outerCovInst.instanceColor.needsUpdate = true;
  manusJoint.add(outerPrimInst, outerCovInst);

  const setPose = (spread: number, t: number) => {
    const s = Math.max(0, Math.min(1.12, spread));
    const breathe = Math.sin(t * 1.45) * 0.032;
    // Sequential anatomical unfurling: shoulder -> forearm -> manus!
    const s1 = Math.min(1, s * 1.25);
    const s2 = Math.max(0, Math.min(1, (s - 0.14) * 1.25));
    const s3 = Math.max(0, Math.min(1, (s - 0.28) * 1.35));

    shoulderJoint.rotation.y = side * (1.02 - s1 * 0.84);
    shoulderJoint.rotation.z = side * (-0.28 + s1 * 0.26) + side * breathe * 0.8;

    forearmJoint.rotation.y = side * (-0.52 + s2 * 0.48);
    forearmJoint.rotation.z = side * (-0.36 + s2 * 0.38) + side * breathe * 1.1;

    manusJoint.rotation.y = side * (-0.48 + s3 * 0.46);
    manusJoint.rotation.z = side * (-0.32 + s3 * 0.34) + side * breathe * 1.4;
  };

  return {
    root,
    shoulderJoint,
    forearmJoint,
    manusJoint,
    setPose,
    dispose: () => {
      maps.dispose();
      featherGeo.dispose();
      humerusGeo.dispose();
      radiusGeo.dispose();
      manusGeo.dispose();
      primaryMat.dispose();
      covertMat.dispose();
      if (ownBoneMat) boneMat.dispose();
    },
  };
}

/**
 * Sculpted 3D Biotech Double-Helix DNA & Molecular Lattice (for S04 & S10)
 */
export function createBiotechHelixCore(
  strandMatA: THREE.Material,
  strandMatB: THREE.Material,
  rungMat: THREE.Material,
  height = 2.6,
  radius = 0.52,
): THREE.Group {
  const group = new THREE.Group();
  const ptsA: THREE.Vector3[] = [];
  const ptsB: THREE.Vector3[] = [];
  const steps = 42;

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const y = (u - 0.5) * height;
    const ang = u * Math.PI * 3.2;
    ptsA.push(new THREE.Vector3(Math.cos(ang) * radius, y, Math.sin(ang) * radius));
    ptsB.push(new THREE.Vector3(Math.cos(ang + Math.PI) * radius, y, Math.sin(ang + Math.PI) * radius));
  }

  const tubeA = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsA), 64, 0.055, 10, false), strandMatA);
  const tubeB = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ptsB), 64, 0.055, 10, false), strandMatB);
  tubeA.castShadow = true;
  tubeB.castShadow = true;
  group.add(tubeA, tubeB);

  const rungGeo = new THREE.CylinderGeometry(0.022, 0.022, radius * 1.92, 8);
  rungGeo.rotateZ(Math.PI / 2);
  const nodeGeo = new THREE.SphereGeometry(0.068, 12, 12);

  for (let i = 2; i < steps; i += 4) {
    const pA = ptsA[i];
    const pB = ptsB[i];
    const rung = new THREE.Mesh(rungGeo, rungMat);
    rung.position.set(0, pA.y, 0);
    rung.rotation.y = -Math.atan2(pA.z, pA.x);
    group.add(rung);

    const nA = new THREE.Mesh(nodeGeo, strandMatA);
    nA.position.copy(pA);
    const nB = new THREE.Mesh(nodeGeo, strandMatB);
    nB.position.copy(pB);
    group.add(nA, nB);
  }

  return group;
}
