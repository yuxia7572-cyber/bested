import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AspectMode, SceneRenderProfile } from './timeline';

/**
 * Refactored WebGL2 Rendering Micro-Kernel (src/core/gfx.ts):
 * - Software WebGL detection (SwiftShader / llvmpipe / WARP) for adaptive cost without disabling shadows
 * - PMREM RoomEnvironment fallback + per-scene custom procedural Gradient + Sun IBL factory (createGradientEnvMap)
 * - Offscreen HDR FBOs with DepthTexture (and 4x MSAA on GPU) for true optical Depth-of-Field
 * - True Khronos AgX, Stephen Hill ACES Filmic, and razor-sharp None print bypass
 * - Per-scene Post-ToneMap LDR targets (rtLdrA, rtLdrB) so cross-medium transitions never snap colors
 * - VRAM auto-parking (parkSecondary shrinks unused FBOs to 2x2)
 */

const FULLSCREEN_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const BLOOM_EXTRACT_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tSrc;
uniform float uThreshold;
out vec4 fragColor;

void main() {
  vec3 c = texture(tSrc, vUv).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float soft = smoothstep(uThreshold * 0.85, uThreshold * 1.25, lum);
  fragColor = vec4(c * soft, 1.0);
}
`;

const KAWASE_BLUR_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uOffset;
out vec4 fragColor;

void main() {
  vec2 d = uTexel * uOffset;
  vec3 c = texture(tSrc, vUv).rgb * 4.0;
  c += texture(tSrc, vUv + vec2( d.x,  d.y)).rgb;
  c += texture(tSrc, vUv + vec2(-d.x,  d.y)).rgb;
  c += texture(tSrc, vUv + vec2( d.x, -d.y)).rgb;
  c += texture(tSrc, vUv + vec2(-d.x, -d.y)).rgb;
  fragColor = vec4(c * 0.125, 1.0);
}
`;

const RESOLVE_TONEMAP_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform sampler2D tBloom;
uniform vec2 uTexel;
uniform int uToneMode;       // 0 = none, 1 = agx, 2 = aces
uniform float uExposure;
uniform float uBloomIntensity;
uniform float uDofEnabled;
uniform float uFocusDist;
uniform float uAperture;
uniform float uNear;
uniform float uFar;
uniform int uIsSoftwareGl;
uniform vec2 uMatteCrop;     // (cropX, cropY) normalized letterbox/pillarbox inset
out vec4 fragColor;

float linearizeDepth(float z) {
  float ndc = z * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(1e-4, uFar + uNear - ndc * (uFar - uNear));
}

// Khronos AgX Standard Inset/Outset + Sigmoid
vec3 agxDefaultContrastApprox(vec3 x) {
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return + 15.5 * x4 * x2
         - 40.14 * x4 * x
         + 31.96 * x4
         - 6.868 * x2 * x
         + 0.4298 * x2
         + 0.1191 * x
         - 0.00232;
}

vec3 tonemapAgX(vec3 val) {
  const mat3 agxMat = mat3(
    0.842479062253094, 0.0423282422610123, 0.0423756549057051,
    0.0784335999999992, 0.878468636469772, 0.0784336,
    0.0792237451477643, 0.0791661274605434, 0.879142973793104
  );
  const mat3 agxMatInv = mat3(
    1.19687900512017, -0.0528968517574562, -0.0529716355144438,
    -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
    -0.0990297440797205, -0.0989611768448433, 1.15107367264116
  );
  vec3 c = agxMat * max(val, vec3(0.0));
  c = clamp(log2(max(c, vec3(1e-5))), -12.47393, 4.026069);
  c = (c - (-12.47393)) / (4.026069 - (-12.47393));
  c = agxDefaultContrastApprox(c);
  c = agxMatInv * c;
  return clamp(c, 0.0, 1.0);
}

// Stephen Hill ACES RRT+ODT fitted approximation
vec3 tonemapACES(vec3 x) {
  const mat3 m1 = mat3(
    0.59719, 0.07600, 0.02840,
    0.35458, 0.90834, 0.13383,
    0.04823, 0.01566, 0.83777
  );
  const mat3 m2 = mat3(
    1.60475, -0.10208, -0.00327,
    -0.53108, 1.10813, -0.07276,
    -0.07367, -0.00605, 1.07602
  );
  vec3 v = m1 * max(x, vec3(0.0));
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clamp(m2 * (a / b), 0.0, 1.0);
}

vec3 linearToSrgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

void main() {
  // Cinema aspect matte bars (1:1 or 2.39:1)
  if (
    vUv.x < uMatteCrop.x || vUv.x > 1.0 - uMatteCrop.x ||
    vUv.y < uMatteCrop.y || vUv.y > 1.0 - uMatteCrop.y
  ) {
    fragColor = vec4(0.02, 0.024, 0.032, 1.0);
    return;
  }

  vec3 col = texture(tScene, vUv).rgb;

  // Genuine Depth-Texture Golden-Angle Bokeh DoF
  if (uDofEnabled > 0.5) {
    float centerDepth = linearizeDepth(texture(tDepth, vUv).r);
    float coc = clamp(abs(centerDepth - uFocusDist) * uAperture * 2.8, 0.0, 1.0);
    if (coc > 0.025) {
      int taps = uIsSoftwareGl > 0 ? 14 : 32;
      float maxR = coc * 9.5;
      vec3 acc = col;
      float wSum = 1.0;
      for (int i = 0; i < 32; i++) {
        if (i >= taps) break;
        float f = (float(i) + 0.5) / float(taps);
        float r = sqrt(f) * maxR;
        float th = float(i) * 2.399963;
        vec2 suv = clamp(vUv + vec2(cos(th), sin(th)) * r * uTexel, vec2(0.002), vec2(0.998));
        float sd = linearizeDepth(texture(tDepth, suv).r);
        float sCoc = clamp(abs(sd - uFocusDist) * uAperture * 2.8, 0.0, 1.0);
        float w = (sd < centerDepth ? sCoc : 1.0) * 0.85 + 0.15;
        acc += texture(tScene, suv).rgb * w;
        wSum += w;
      }
      col = acc / wSum;
    }
  }

  // Selective bloom (strictly zero when profile disables bloom)
  if (uBloomIntensity > 0.001) {
    col += texture(tBloom, vUv).rgb * uBloomIntensity;
  }

  if (uToneMode == 0) {
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  } else {
    col *= uExposure;
    vec3 mapped = uToneMode == 1 ? tonemapAgX(col) : tonemapACES(col);
    fragColor = vec4(linearToSrgb(mapped), 1.0);
  }
}
`;

const BLIT_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tSrc;
out vec4 fragColor;
void main() {
  fragColor = texture(tSrc, vUv);
}
`;

const GRADIENT_IBL_VERT = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
out vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const GRADIENT_IBL_FRAG = /* glsl */ `
precision highp float;
in vec3 vDir;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uBot;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
out vec4 fragColor;
void main() {
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 c = y >= 0.0
    ? mix(uMid, uTop, pow(clamp(y, 0.0, 1.0), 0.65))
    : mix(uMid, uBot, pow(clamp(-y, 0.0, 1.0), 0.72));
  float sunAlign = max(dot(d, normalize(uSunDir)), 0.0);
  c += uSunCol * (pow(sunAlign, 18.0) * 2.2 + pow(sunAlign, 3.0) * 0.25);
  fragColor = vec4(c, 1.0);
}
`;

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function computeAspectMatteCrop(
  aspectMode: AspectMode,
  viewportWidth: number,
  viewportHeight: number,
): { cropX: number; cropY: number } {
  const viewAspect = viewportWidth / Math.max(1, viewportHeight);
  if (aspectMode === '1:1') {
    if (viewAspect > 1.02) {
      const targetW = viewportHeight;
      return { cropX: Math.max(0, (viewportWidth - targetW) / (2 * viewportWidth)), cropY: 0 };
    }
    return { cropX: 0, cropY: 0 };
  }
  if (aspectMode === '2.39:1') {
    const targetAspect = 2.39;
    if (viewAspect < targetAspect - 0.02) {
      const targetH = viewportWidth / targetAspect;
      return { cropX: 0, cropY: Math.max(0, (viewportHeight - targetH) / (2 * viewportHeight)) };
    }
    return { cropX: 0, cropY: 0 };
  }
  return { cropX: 0, cropY: 0 };
}

export class GfxKernel {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly isSoftwareGl: boolean;
  public readonly envMap: THREE.Texture;

  public readonly rtA: THREE.WebGLRenderTarget;
  public readonly rtB: THREE.WebGLRenderTarget;
  public readonly rtLdrA: THREE.WebGLRenderTarget;
  public readonly rtLdrB: THREE.WebGLRenderTarget;
  private readonly rtBloom0: THREE.WebGLRenderTarget;
  private readonly rtBloom1: THREE.WebGLRenderTarget;
  private readonly rtBloom2: THREE.WebGLRenderTarget;

  private readonly quadScene = new THREE.Scene();
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeo = new THREE.PlaneGeometry(2, 2);
  private readonly quadMesh: THREE.Mesh;

  private readonly extractMat: THREE.RawShaderMaterial;
  private readonly blurMat: THREE.RawShaderMaterial;
  private readonly resolveMat: THREE.RawShaderMaterial;
  private readonly blitMat: THREE.RawShaderMaterial;

  public width = 1280;
  public height = 720;
  public pixelRatio = 1;

  constructor(container: HTMLElement, pxOverride?: number) {
    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // Handled atomically per scene in Resolve Pass
    // Enable PCFSoftShadowMap everywhere (smaller shadow maps on SwiftShader if needed per light)
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.pixelRatio = pxOverride ?? (this.isSoftwareGl ? 1 : Math.min(dpr, 2));
    this.renderer.setPixelRatio(this.pixelRatio);

    // Zero-dependency procedural studio environment map fallback
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const makeHdrTarget = () => {
      const rt = new THREE.WebGLRenderTarget(16, 16, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        samples: this.isSoftwareGl ? 0 : 4,
      });
      rt.depthTexture = new THREE.DepthTexture(16, 16);
      rt.depthTexture.type = THREE.UnsignedIntType;
      return rt;
    };

    const makeLdrTarget = () =>
      new THREE.WebGLRenderTarget(16, 16, {
        type: THREE.UnsignedByteType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      });

    this.rtA = makeHdrTarget();
    this.rtB = makeHdrTarget();
    this.rtLdrA = makeLdrTarget();
    this.rtLdrB = makeLdrTarget();
    this.rtBloom0 = makeLdrTarget();
    this.rtBloom1 = makeLdrTarget();
    this.rtBloom2 = makeLdrTarget();

    this.extractMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_EXTRACT_FRAG,
      uniforms: {
        tSrc: { value: null },
        uThreshold: { value: 0.9 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: KAWASE_BLUR_FRAG,
      uniforms: {
        tSrc: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 320, 1 / 180) },
        uOffset: { value: 1.5 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.resolveMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: RESOLVE_TONEMAP_FRAG,
      uniforms: {
        tScene: { value: null },
        tDepth: { value: null },
        tBloom: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
        uToneMode: { value: 1 },
        uExposure: { value: 1.0 },
        uBloomIntensity: { value: 0 },
        uDofEnabled: { value: 0 },
        uFocusDist: { value: 3.1 },
        uAperture: { value: 0.04 },
        uNear: { value: 0.1 },
        uFar: { value: 100.0 },
        uIsSoftwareGl: { value: this.isSoftwareGl ? 1 : 0 },
        uMatteCrop: { value: new THREE.Vector2(0, 0) },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.blitMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLIT_FRAG,
      uniforms: { tSrc: { value: null } },
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.blitMat);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);

    this.resize(container.clientWidth || 1280, container.clientHeight || 720);
  }

  /**
   * Generate a tailored PMREM reflection environment map matching a scene's palette and sun angle,
   * eliminating generic grey RoomEnvironment reflection patches on sunlit wood, porcelain, or brass.
   * Caller owns and must dispose() the returned texture in scene.dispose().
   */
  createGradientEnvMap(
    topHex: string,
    midHex: string,
    botHex: string,
    sunDir = new THREE.Vector3(0.45, 0.72, 0.52),
    sunHex = '#FFF1D4',
    sunPower = 1.0,
  ): THREE.Texture {
    const prevTarget = this.renderer.getRenderTarget();
    const envScene = new THREE.Scene();
    const domeGeo = new THREE.SphereGeometry(10, 24, 16);
    const domeMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: GRADIENT_IBL_VERT,
      fragmentShader: GRADIENT_IBL_FRAG,
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: new THREE.Color(topHex) },
        uMid: { value: new THREE.Color(midHex) },
        uBot: { value: new THREE.Color(botHex) },
        uSunDir: { value: sunDir.clone().normalize() },
        uSunCol: { value: new THREE.Color(sunHex).multiplyScalar(sunPower) },
      },
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    envScene.add(dome);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    domeGeo.dispose();
    domeMat.dispose();
    this.renderer.setRenderTarget(prevTarget);
    return rt.texture;
  }

  resize(width: number, height: number): void {
    this.width = Math.max(64, Math.floor(width));
    this.height = Math.max(64, Math.floor(height));
    this.renderer.setSize(this.width, this.height, false);
    const rw = Math.max(64, Math.floor(this.width * this.pixelRatio));
    const rh = Math.max(64, Math.floor(this.height * this.pixelRatio));

    this.rtA.setSize(rw, rh);
    this.rtLdrA.setSize(rw, rh);
    this.rtBloom0.setSize(Math.max(32, rw >> 2), Math.max(32, rh >> 2));
    this.rtBloom1.setSize(Math.max(32, rw >> 3), Math.max(32, rh >> 3));
    this.rtBloom2.setSize(Math.max(32, rw >> 2), Math.max(32, rh >> 2));
  }

  ensureSecondarySize(): void {
    const rw = Math.max(64, Math.floor(this.width * this.pixelRatio));
    const rh = Math.max(64, Math.floor(this.height * this.pixelRatio));
    if (this.rtB.width !== rw || this.rtB.height !== rh) {
      this.rtB.setSize(rw, rh);
      this.rtLdrB.setSize(rw, rh);
    }
  }

  /** VRAM auto-parking: shrink unused secondary targets to 2x2 */
  parkSecondary(): void {
    if (this.rtB.width > 4) {
      this.rtB.setSize(2, 2);
      this.rtLdrB.setSize(2, 2);
    }
  }

  resolveToTarget(
    srcHdr: THREE.WebGLRenderTarget,
    dest: THREE.WebGLRenderTarget | null,
    profile: SceneRenderProfile,
    cameraNear = 0.1,
    cameraFar = 100,
    matteOverride?: { cropX: number; cropY: number },
  ): void {
    const useBloom = profile.bloom.enabled && profile.bloom.intensity > 0.005;
    if (useBloom) {
      this.extractMat.uniforms.tSrc.value = srcHdr.texture;
      this.extractMat.uniforms.uThreshold.value = profile.bloom.threshold;
      this.quadMesh.material = this.extractMat;
      this.renderer.setRenderTarget(this.rtBloom0);
      this.renderer.render(this.quadScene, this.quadCam);

      this.blurMat.uniforms.tSrc.value = this.rtBloom0.texture;
      (this.blurMat.uniforms.uTexel.value as THREE.Vector2).set(
        1 / this.rtBloom0.width,
        1 / this.rtBloom0.height,
      );
      this.blurMat.uniforms.uOffset.value = 1.6 + profile.bloom.radius * 1.4;
      this.quadMesh.material = this.blurMat;
      this.renderer.setRenderTarget(this.rtBloom1);
      this.renderer.render(this.quadScene, this.quadCam);

      this.blurMat.uniforms.tSrc.value = this.rtBloom1.texture;
      (this.blurMat.uniforms.uTexel.value as THREE.Vector2).set(
        1 / this.rtBloom1.width,
        1 / this.rtBloom1.height,
      );
      this.blurMat.uniforms.uOffset.value = 2.2 + profile.bloom.radius * 1.8;
      this.renderer.setRenderTarget(this.rtBloom2);
      this.renderer.render(this.quadScene, this.quadCam);
    }

    const u = this.resolveMat.uniforms;
    u.tScene.value = srcHdr.texture;
    u.tDepth.value = srcHdr.depthTexture;
    u.tBloom.value = this.rtBloom2.texture;
    (u.uTexel.value as THREE.Vector2).set(1 / srcHdr.width, 1 / srcHdr.height);
    u.uToneMode.value =
      profile.toneMapping === 'none' ? 0 : profile.toneMapping === 'agx' ? 1 : 2;
    u.uExposure.value = profile.exposure;
    u.uBloomIntensity.value = useBloom ? profile.bloom.intensity : 0;
    u.uDofEnabled.value = profile.dof.enabled ? 1 : 0;
    u.uFocusDist.value = profile.dof.focusDist;
    u.uAperture.value = profile.dof.aperture;
    u.uNear.value = cameraNear;
    u.uFar.value = cameraFar;

    const crop = matteOverride ?? computeAspectMatteCrop(profile.aspectMode, this.width, this.height);
    (u.uMatteCrop.value as THREE.Vector2).set(crop.cropX, crop.cropY);

    this.quadMesh.material = this.resolveMat;
    this.renderer.setRenderTarget(dest);
    this.renderer.render(this.quadScene, this.quadCam);
  }

  blitTexture(tex: THREE.Texture, dest: THREE.WebGLRenderTarget | null = null): void {
    this.blitMat.uniforms.tSrc.value = tex;
    this.quadMesh.material = this.blitMat;
    this.renderer.setRenderTarget(dest);
    this.renderer.render(this.quadScene, this.quadCam);
  }

  getMemoryStats(): { calls: number; triangles: number; geometries: number; textures: number } {
    const info = this.renderer.info;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
    };
  }

  dispose(): void {
    this.rtA.dispose();
    this.rtB.dispose();
    this.rtLdrA.dispose();
    this.rtLdrB.dispose();
    this.rtBloom0.dispose();
    this.rtBloom1.dispose();
    this.rtBloom2.dispose();
    this.envMap.dispose();
    this.quadGeo.dispose();
    this.extractMat.dispose();
    this.blurMat.dispose();
    this.resolveMat.dispose();
    this.blitMat.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
