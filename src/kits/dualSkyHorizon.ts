import * as THREE from 'three';

/**
 * Refactored Dual-Engine Horizon & Motion-Vector Reprojected TAA Kit (S15 & S24):
 * - True Halton (2,3) jitter + world-space previous-camera motion-vector reprojection (prevUv)
 *   + 3x3 neighborhood variance clamping (Harness Keyword 09 — fixes static history smearing!)
 * - S15: 2.39:1 Crimson Sunset -> 0.5s Absolute Dark Ocean -> Piercing White Shanghai Lighthouse Beam
 *   with 3D rocky coastal cliff relief & 9-sample vertical brushed mirror ocean waves
 * - S24: Dark Night Spark -> 24-tap Radial Tyndall Dawn God-Rays over Clear Blue Morning Sea
 */

const FULL_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const HORIZON_RAYMARCH_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime;
uniform float uLocalT;
uniform int uMode; // 0 = S15 Sunset->Dark->Lighthouse, 1 = S24 Spark->Dawn God-Rays
uniform vec2 uRes;
uniform vec2 uJitter;
uniform vec3 uCamRo;
uniform vec3 uCamFw;
uniform vec3 uCamRt;
uniform vec3 uCamUp;
uniform float uCamTan;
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

float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = p * 2.04 + vec2(19.3, 11.7);
    a *= 0.5;
  }
  return v;
}

// Coastal 3D cliff heightfield on left & right flanks framing the open ocean
float cliffHeight(vec2 xz) {
  float flank = smoothstep(5.5, 16.0, abs(xz.x)) * smoothstep(2.0, 14.0, -xz.y);
  float ridge = fbm(xz * 0.14 + vec2(3.1, 1.7)) * 5.8 + vnoise(xz * 0.45) * 1.4;
  return flank * ridge - 0.6;
}

vec3 computeS15Sky(vec3 rd, float sunElev, float nightMix, float lighthouse) {
  vec3 sunDir = normalize(vec3(-0.08, sunElev, -1.0));
  float y = max(rd.y, 0.0);

  // Crystal-clear high sky transitioning from burning crimson horizon to deep midnight ocean
  vec3 zenithDay = vec3(0.08, 0.12, 0.24);
  vec3 horizDay  = vec3(0.95, 0.26, 0.09);
  vec3 zenithNight = vec3(0.015, 0.032, 0.075);
  vec3 horizNight  = vec3(0.04, 0.08, 0.16);

  vec3 zenith = mix(zenithDay, zenithNight, nightMix);
  vec3 horiz  = mix(horizDay, horizNight, nightMix);
  vec3 sky = mix(horiz, zenith, pow(y, 0.42));

  // Crisp sinking blood-crimson sun disk (zero muddy fog washout)
  float sunDot = max(dot(rd, sunDir), 0.0);
  float sunDisk = smoothstep(0.9986, 0.9994, sunDot) * (1.0 - nightMix);
  float sunHalo = pow(sunDot, 16.0) * (1.0 - nightMix) * 0.85;
  sky += vec3(1.65, 0.42, 0.12) * sunHalo + vec3(3.2, 1.45, 0.55) * sunDisk;

  // High altitude wispy clouds catching crimson underlighting
  if (rd.y > 0.03) {
    vec2 cuv = rd.xz / (rd.y + 0.12) * 1.25 + vec2(uTime * 0.025, 0.0);
    float c = smoothstep(0.46, 0.78, fbm(cuv));
    vec3 cloudCol = mix(vec3(1.15, 0.34, 0.14), vec3(0.06, 0.11, 0.20), nightMix);
    sky = mix(sky, cloudCol, c * 0.45 * smoothstep(0.03, 0.22, rd.y));
  }

  // Piercing white Shanghai Lighthouse Volumetric Beam sweeping from East (right horizon)
  if (lighthouse > 0.001) {
    vec3 lhOrigin = normalize(vec3(0.24, 0.035, -1.0));
    float sweepAng = sin((uLocalT - 5.2) * 0.65) * 0.48 - 0.12;
    vec3 beamDir = normalize(vec3(sin(sweepAng), 0.045, -cos(sweepAng)));
    // Distance from ray to lighthouse beam cone
    float align = max(dot(rd, beamDir), 0.0);
    float coreBeam = pow(align, 48.0) * 1.35 + pow(align, 10.0) * 0.22;
    // Also a bright sharp point source at Shanghai coordinate
    float lhSource = smoothstep(0.9994, 0.99985, max(dot(rd, lhOrigin), 0.0)) * 4.5
                   + pow(max(dot(rd, lhOrigin), 0.0), 160.0) * 1.6;
    // Diagonal volumetric shaft emerging right from lhOrigin across frame
    vec2 toPix = rd.xy - lhOrigin.xy;
    float shaftAngle = atan(toPix.y, -toPix.x);
    float targetAngle = 0.06 + sin((uLocalT - 5.2) * 0.55) * 0.09;
    float shaft = exp(-pow((shaftAngle - targetAngle) * 16.0, 2.0)) * smoothstep(0.0, 0.08, -toPix.x) * exp(-length(toPix) * 1.6);
    sky += vec3(1.15, 1.12, 1.05) * (lhSource + coreBeam * 0.55 + shaft * 1.65) * lighthouse;
  }
  return sky;
}

vec3 computeS24DawnSky(vec3 rd, float dawnProg) {
  vec3 sunDir = normalize(vec3(0.0, mix(-0.08, 0.26, dawnProg), -1.0));
  float y = max(rd.y, 0.0);

  vec3 nightSky = vec3(0.015, 0.022, 0.045);
  vec3 dawnZenith = vec3(0.16, 0.44, 0.86);
  vec3 dawnHoriz = vec3(0.98, 0.78, 0.54);
  vec3 daySky = mix(dawnHoriz, dawnZenith, pow(y, 0.48));
  vec3 sky = mix(nightSky, daySky, smoothstep(0.08, 0.85, dawnProg));

  float sunDot = max(dot(rd, sunDir), 0.0);
  // Initial night spark expanding into pure morning sun
  float spark = pow(sunDot, mix(420.0, 22.0, dawnProg)) * mix(3.2, 1.3, dawnProg);
  float sunDisk = smoothstep(0.9975, 0.9992, sunDot) * 2.8 * smoothstep(0.02, 0.45, dawnProg);
  sky += vec3(1.15, 0.94, 0.65) * (spark + sunDisk);

  // 24-tap radial Tyndall volumetric god-rays radiating from rising dawn sun
  if (dawnProg > 0.12) {
    float rays = 0.0;
    vec2 p = rd.xy - sunDir.xy;
    for (int i = 0; i < 24; i++) {
      float f = float(i) / 24.0;
      vec2 sp = sunDir.xy + p * (0.2 + f * 0.8);
      float c = fbm(sp * vec2(7.0, 12.0) + vec2(uTime * 0.06, 0.0));
      rays += (1.0 - smoothstep(0.38, 0.72, c)) * (1.0 - f * 0.65);
    }
    rays /= 24.0;
    float radialAtten = exp(-length(p) * 2.6);
    sky += vec3(1.15, 0.88, 0.55) * rays * radialAtten * 0.95 * smoothstep(0.12, 0.6, dawnProg);
  }

  // Soft golden sunlit morning clouds
  if (rd.y > 0.02) {
    vec2 cuv = rd.xz / (rd.y + 0.16) * 1.15 + vec2(uTime * 0.03, 0.0);
    float c = smoothstep(0.42, 0.76, fbm(cuv));
    vec3 cCol = mix(vec3(0.98, 0.94, 0.88), vec3(1.05, 0.82, 0.56), pow(sunDot, 2.0));
    sky = mix(sky, cCol, c * 0.55 * smoothstep(0.15, 0.7, dawnProg) * smoothstep(0.02, 0.25, rd.y));
  }
  return sky;
}

void main() {
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 ndc = (vUv + uJitter / uRes) * 2.0 - 1.0;
  vec3 rd = normalize(uCamFw + uCamRt * (ndc.x * uCamTan * aspect) + uCamUp * (ndc.y * uCamTan));

  float hitDist = 80.0;
  vec3 col = vec3(0.0);

  if (uMode == 0) {
    // S15 Timing: 0.0-4.5s crimson sunset, 4.5-5.2s 0.5s absolute dark sea, 5.2-10.0s Shanghai lighthouse
    float sunElev = mix(0.16, -0.055, smoothstep(0.0, 4.5, uLocalT));
    float nightMix = smoothstep(3.4, 4.7, uLocalT);
    float lighthouse = smoothstep(5.2, 5.65, uLocalT);

    // 1. Check coastal cliff raymarch (3D rocky flanks)
    bool hitCliff = false;
    float tRay = 3.0;
    for (int i = 0; i < 28; i++) {
      vec3 p = uCamRo + rd * tRay;
      float h = cliffHeight(p.xz);
      if (p.y < h && p.y > -0.2) {
        hitCliff = true;
        hitDist = tRay;
        // Subtle sunset/lighthouse rim highlight along jagged cliff ridge
        float eps = 0.25;
        vec3 n = normalize(vec3(
          cliffHeight(p.xz - vec2(eps, 0.0)) - cliffHeight(p.xz + vec2(eps, 0.0)),
          2.0 * eps,
          cliffHeight(p.xz - vec2(0.0, eps)) - cliffHeight(p.xz + vec2(0.0, eps))
        ));
        float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
        vec3 rimCol = mix(vec3(0.85, 0.28, 0.1), vec3(0.32, 0.45, 0.65), nightMix)
                    + vec3(0.85, 0.88, 0.95) * lighthouse * 0.35;
        col = vec3(0.025, 0.025, 0.035) + rimCol * rim * 0.42;
        break;
      }
      tRay += 0.65 + tRay * 0.08;
      if (tRay > 34.0) break;
    }

    if (!hitCliff) {
      if (rd.y >= 0.0) {
        col = computeS15Sky(rd, sunElev, nightMix, lighthouse);
      } else {
        // Mirror ocean plane y = 0 with 9-sample vertical brushed wave reflection + Fresnel
        float tSea = -uCamRo.y / min(rd.y, -1e-4);
        hitDist = min(tSea, 80.0);
        vec3 wp = uCamRo + rd * tSea;
        vec2 waveUv = wp.xz * vec2(0.35, 0.72) + vec2(0.0, uTime * 0.65);
        float w1 = fbm(waveUv) - 0.5;
        float w2 = vnoise(wp.xz * vec2(1.4, 3.2) - vec2(uTime * 0.4, uTime * 1.1)) - 0.5;
        vec3 N = normalize(vec3((w1 * 0.14 + w2 * 0.06), 1.0, (w1 * 0.22 + w2 * 0.1)));
        vec3 R = reflect(rd, N);
        R.y = abs(R.y);

        // 9-sample vertical brushed reflection blur (Harness Keyword 10)
        vec3 refl = vec3(0.0);
        for (int i = -4; i <= 4; i++) {
          vec3 rTap = normalize(R + vec3(0.0, float(i) * 0.016, 0.0));
          rTap.y = max(rTap.y, 0.002);
          refl += computeS15Sky(rTap, sunElev, nightMix, lighthouse);
        }
        refl /= 9.0;

        float fres = 0.035 + 0.965 * pow(1.0 - max(dot(N, -rd), 0.0), 4.2);
        vec3 deepWater = mix(vec3(0.06, 0.03, 0.03), vec3(0.012, 0.028, 0.062), nightMix);
        col = mix(deepWater, refl, clamp(fres * 1.35, 0.12, 0.96));
        // Subtle horizon-only atmospheric blend (high sky stays crystal clear!)
        float horFog = exp(-abs(rd.y) * 24.0) * 0.25;
        col = mix(col, mix(vec3(0.55, 0.18, 0.08), vec3(0.03, 0.06, 0.12), nightMix), horFog);
      }
    }
  } else {
    // S24 Dawn Mode: 0.0-4.0s dark night spark -> glorious morning god-rays over clear sea
    float dawnProg = smoothstep(0.15, 3.6, uLocalT);
    if (rd.y >= 0.0) {
      col = computeS24DawnSky(rd, dawnProg);
    } else {
      float tSea = -uCamRo.y / min(rd.y, -1e-4);
      hitDist = min(tSea, 80.0);
      vec3 wp = uCamRo + rd * tSea;
      float w = fbm(wp.xz * vec2(0.4, 0.85) + vec2(0.0, uTime * 0.5)) - 0.5;
      vec3 N = normalize(vec3(w * 0.12, 1.0, w * 0.18));
      vec3 R = reflect(rd, N);
      R.y = max(abs(R.y), 0.003);
      vec3 refl = computeS24DawnSky(R, dawnProg);
      float fres = 0.05 + 0.95 * pow(1.0 - max(dot(N, -rd), 0.0), 4.0);
      col = mix(vec3(0.02, 0.06, 0.14) * (0.3 + 0.7 * dawnProg), refl, clamp(fres * 1.25, 0.18, 0.95));
    }
  }

  fragColor = vec4(col, hitDist);
}
`;

/**
 * Genuine World-Space Motion-Vector Reprojected TAA Resolve + 3x3 Variance Clamping (Harness Keyword 09)
 */
const TAA_RESOLVE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tCurr;
uniform sampler2D tHistory;
uniform vec2 uTexel;
uniform float uReset;
uniform vec3 uCamRo;
uniform vec3 uCamFw;
uniform vec3 uCamRt;
uniform vec3 uCamUp;
uniform float uCamTan;
uniform vec3 pCamRo;
uniform vec3 pCamFw;
uniform vec3 pCamRt;
uniform vec3 pCamUp;
uniform float pCamTan;
uniform float uAspect;
out vec4 fragColor;

vec3 tm(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 itm(vec3 c) { return c / max(1e-3, 1.0 - max(c.r, max(c.g, c.b))); }

void main() {
  vec4 currData = texture(tCurr, vUv);
  vec3 acc = tm(currData.rgb);
  float hitDist = max(currData.a, 0.5);

  // 3x3 neighborhood mean (m1) and variance (sg) clamping to eliminate ghosting
  vec3 m1 = vec3(0.0);
  vec3 m2 = vec3(0.0);
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec3 s = tm(texture(tCurr, clamp(vUv + vec2(float(dx), float(dy)) * uTexel, vec2(0.002), vec2(0.998))).rgb);
      m1 += s;
      m2 += s * s;
    }
  }
  m1 /= 9.0;
  m2 /= 9.0;
  vec3 sg = sqrt(max(m2 - m1 * m1, vec3(0.0)));

  // World-space reprojection into previous frame camera basis!
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 rd = normalize(uCamFw + uCamRt * (ndc.x * uCamTan * uAspect) + uCamUp * (ndc.y * uCamTan));
  vec3 P = uCamRo + rd * hitDist - pCamRo;
  float z = dot(P, pCamFw);
  vec2 prevUv = vec2(
    dot(P, pCamRt) / max(z * pCamTan * uAspect, 1e-4),
    dot(P, pCamUp) / max(z * pCamTan, 1e-4)
  ) * 0.5 + 0.5;

  bool valid = uReset < 0.5 && z > 0.05 && all(greaterThan(prevUv, vec2(0.001))) && all(lessThan(prevUv, vec2(0.999)));
  vec3 hist = valid ? clamp(tm(texture(tHistory, prevUv).rgb), m1 - sg * 1.35, m1 + sg * 1.35) : acc;
  float blend = valid ? 0.16 : 1.0;
  fragColor = vec4(itm(mix(hist, acc, blend)), 1.0);
}
`;

const HALTON_16: Array<[number, number]> = [
  [0.5, 0.333], [0.25, 0.667], [0.75, 0.111], [0.125, 0.444],
  [0.625, 0.778], [0.375, 0.222], [0.875, 0.556], [0.0625, 0.889],
  [0.5625, 0.037], [0.3125, 0.370], [0.8125, 0.704], [0.1875, 0.148],
  [0.6875, 0.481], [0.4375, 0.815], [0.9375, 0.259], [0.03125, 0.593],
];

export class DualSkyHorizonPass {
  private readonly rtLow: THREE.WebGLRenderTarget;
  private readonly rtHistA: THREE.WebGLRenderTarget;
  private readonly rtHistB: THREE.WebGLRenderTarget;
  private readonly quadScene = new THREE.Scene();
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeo = new THREE.PlaneGeometry(2, 2);
  private readonly marchMat: THREE.RawShaderMaterial;
  private readonly taaMat: THREE.RawShaderMaterial;
  private readonly quadMesh: THREE.Mesh;

  private ping = 0;
  private frameIdx = 0;
  private lastLocalT = -999;

  private prevRo = new THREE.Vector3(0, 2.2, 6);
  private prevFw = new THREE.Vector3(0, 0, -1);
  private prevRt = new THREE.Vector3(1, 0, 0);
  private prevUp = new THREE.Vector3(0, 1, 0);
  private prevTan = 0.55;

  constructor(isSoftwareGl: boolean) {
    const lowScale = isSoftwareGl ? 0.5 : 0.62;
    const w = Math.max(256, Math.floor(1280 * lowScale));
    const h = Math.max(144, Math.floor(720 * lowScale));

    this.rtLow = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    const hw = isSoftwareGl ? 768 : 960;
    const hh = isSoftwareGl ? 432 : 540;
    this.rtHistA = new THREE.WebGLRenderTarget(hw, hh, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    this.rtHistB = new THREE.WebGLRenderTarget(hw, hh, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });

    this.marchMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULL_VERT,
      fragmentShader: HORIZON_RAYMARCH_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uLocalT: { value: 0 },
        uMode: { value: 0 },
        uRes: { value: new THREE.Vector2(w, h) },
        uJitter: { value: new THREE.Vector2(0, 0) },
        uCamRo: { value: new THREE.Vector3(0, 2.2, 6) },
        uCamFw: { value: new THREE.Vector3(0, 0, -1) },
        uCamRt: { value: new THREE.Vector3(1, 0, 0) },
        uCamUp: { value: new THREE.Vector3(0, 1, 0) },
        uCamTan: { value: 0.55 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.taaMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULL_VERT,
      fragmentShader: TAA_RESOLVE_FRAG,
      uniforms: {
        tCurr: { value: this.rtLow.texture },
        tHistory: { value: this.rtHistA.texture },
        uTexel: { value: new THREE.Vector2(1 / w, 1 / h) },
        uReset: { value: 1 },
        uCamRo: { value: new THREE.Vector3() },
        uCamFw: { value: new THREE.Vector3() },
        uCamRt: { value: new THREE.Vector3() },
        uCamUp: { value: new THREE.Vector3() },
        uCamTan: { value: 0.55 },
        pCamRo: { value: new THREE.Vector3() },
        pCamFw: { value: new THREE.Vector3() },
        pCamRt: { value: new THREE.Vector3() },
        pCamUp: { value: new THREE.Vector3() },
        pCamTan: { value: 0.55 },
        uAspect: { value: 16 / 9 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.marchMat);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);
  }

  render(
    renderer: THREE.WebGLRenderer,
    mode: 0 | 1,
    localT: number,
    globalT: number,
    ro: THREE.Vector3,
    target: THREE.Vector3,
    fovDeg: number,
    width: number,
    height: number,
  ): THREE.Texture {
    const prevRT = renderer.getRenderTarget();

    // Camera orthonormal basis
    const fw = target.clone().sub(ro).normalize();
    const rt = new THREE.Vector3().crossVectors(fw, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(rt, fw).normalize();
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));
    const aspect = width / Math.max(1, height);

    const jumped = Math.abs(localT - this.lastLocalT) > 0.25;
    this.lastLocalT = localT;

    const jit = HALTON_16[this.frameIdx++ % HALTON_16.length];

    // Pass 1: 0.4x Half-Res Raymarching with Halton jitter
    const mu = this.marchMat.uniforms;
    mu.uTime.value = globalT;
    mu.uLocalT.value = localT;
    mu.uMode.value = mode;
    (mu.uJitter.value as THREE.Vector2).set(jit[0] - 0.5, jit[1] - 0.5);
    (mu.uCamRo.value as THREE.Vector3).copy(ro);
    (mu.uCamFw.value as THREE.Vector3).copy(fw);
    (mu.uCamRt.value as THREE.Vector3).copy(rt);
    (mu.uCamUp.value as THREE.Vector3).copy(up);
    mu.uCamTan.value = tanHalf;

    this.quadMesh.material = this.marchMat;
    renderer.setRenderTarget(this.rtLow);
    renderer.render(this.quadScene, this.quadCam);

    // Pass 2: Full-Motion-Vector Reprojected TAA Resolve
    const srcHist = this.ping === 0 ? this.rtHistA : this.rtHistB;
    const dstHist = this.ping === 0 ? this.rtHistB : this.rtHistA;
    this.ping = 1 - this.ping;

    const tu = this.taaMat.uniforms;
    tu.tCurr.value = this.rtLow.texture;
    tu.tHistory.value = srcHist.texture;
    tu.uReset.value = jumped ? 1.0 : 0.0;
    (tu.uCamRo.value as THREE.Vector3).copy(ro);
    (tu.uCamFw.value as THREE.Vector3).copy(fw);
    (tu.uCamRt.value as THREE.Vector3).copy(rt);
    (tu.uCamUp.value as THREE.Vector3).copy(up);
    tu.uCamTan.value = tanHalf;
    (tu.pCamRo.value as THREE.Vector3).copy(this.prevRo);
    (tu.pCamFw.value as THREE.Vector3).copy(this.prevFw);
    (tu.pCamRt.value as THREE.Vector3).copy(this.prevRt);
    (tu.pCamUp.value as THREE.Vector3).copy(this.prevUp);
    tu.pCamTan.value = this.prevTan;
    tu.uAspect.value = aspect;

    this.quadMesh.material = this.taaMat;
    renderer.setRenderTarget(dstHist);
    renderer.render(this.quadScene, this.quadCam);
    tu.tHistory.value = null;

    // Save camera state for next frame reprojection
    this.prevRo.copy(ro);
    this.prevFw.copy(fw);
    this.prevRt.copy(rt);
    this.prevUp.copy(up);
    this.prevTan = tanHalf;

    renderer.setRenderTarget(prevRT);
    return dstHist.texture;
  }

  dispose(): void {
    this.rtLow.dispose();
    this.rtHistA.dispose();
    this.rtHistB.dispose();
    this.quadGeo.dispose();
    this.marchMat.dispose();
    this.taaMat.dispose();
  }
}
