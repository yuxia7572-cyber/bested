import * as THREE from 'three';

/**
 * Swiss Analytical Editorial GLSL Shader Kit (Harness Keyword 10):
 * Provides fwidth()-antialiased 2D SDF primitives, organic paper fiber tooth(),
 * and a non-blocking local asset loader hook for public/assets/slots/*.webp.
 */

export const EDITORIAL_SDF_COMMON = /* glsl */ `
precision highp float;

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

// Micro-scale paper fiber texture (Swiss fine-art print tooth)
float paperTooth(vec2 uv, vec2 res) {
  vec2 px = uv * res;
  float fine = vnoise(px * 0.42) * 0.65 + vnoise(px * vec2(0.14, 0.85)) * 0.35;
  return (fine - 0.5) * 0.032;
}

// Perfect derivative-based anti-aliased SDF coverage
float aaFill(float d) {
  return clamp(0.5 - d / max(fwidth(d), 1e-4), 0.0, 1.0);
}

float aaStroke(float d, float halfWidth) {
  return aaFill(abs(d) - halfWidth);
}

float sdBox(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdCircle(vec2 p, float r) {
  return length(p) - r;
}
`;

export const EDITORIAL_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export function createEditorialQuadScene(
  fragmentBody: string,
  extraUniforms: Record<string, THREE.IUniform> = {},
): {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  material: THREE.RawShaderMaterial;
  dispose: () => void;
} {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geo = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: EDITORIAL_VERT,
    fragmentShader: `${EDITORIAL_SDF_COMMON}\n${fragmentBody}`,
    uniforms: {
      uTime: { value: 0 },
      uRes: { value: new THREE.Vector2(1920, 1080) },
      uBeat: { value: 0 },
      ...extraUniforms,
    },
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    scene,
    camera,
    material,
    dispose: () => {
      geo.dispose();
      material.dispose();
    },
  };
}

/**
 * Non-blocking optional local asset probe for public/assets/slots/<filename>
 * (Harness 5.4 hook: loads transparently when present, silently uses procedural fallback otherwise).
 */
export function probeOptionalSlotTexture(
  url: string,
  onReady: (tex: THREE.Texture) => void,
): void {
  if (typeof window === 'undefined') return;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    onReady(tex);
  };
  img.onerror = () => {
    // Expected when optional local drop-in asset is absent — procedural shader handles rendering cleanly.
  };
  img.src = url;
}
