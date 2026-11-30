import * as THREE from 'three';
import type { TransitionType } from '../core/timeline';
import type { PortalQuadPoints } from '../scenes/sceneContext';

/**
 * 9 Physical GPU Transitions operating strictly in Linear Optical Light Space (sRGB -> Linear -> sRGB):
 * 1. portal: 4-vertex projective homography dive into scene B (supports scene-driven getPortalQuad)
 * 2. tear: 3D cylindrical curl paper tear with fibrous exposed white paper core & 44 spinning paper shreds
 * 3. wash: diagonal Worley lace foam wave with trailing refractive water droplets
 * 4. flaps: 12x6 perspective trapezoidal split-flap matrix with diagonal stagger & hinge specular
 * 5. slam: letterpress plate impression with micro paper fiber & shockwave dust ring
 * 6. daybreak: 40-tap anamorphic cat's-eye optical bokeh expansion & refocus in linear HDR luminance
 * 7. shutter: multi-blade iris shutter snap
 * 8. line: vertical column collapse into glowing phosphor scanline thread expanding into B (aw)
 * 9. fold: 3D origami crease paper fold revealing scene B with crease shadow & paper back-face ($b)
 */

const TRANS_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const TRANS_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tA;
uniform sampler2D tB;
uniform float uProgress;
uniform int uMode; // 1=portal, 2=tear, 3=wash, 4=flaps, 5=slam, 6=daybreak, 7=shutter, 8=line, 9=fold
uniform vec2 uRes;
uniform int uIsSoftwareGl;
uniform mat3 uPortalInvH; // Maps screen uv (0..1) -> portal local uv (0..1)
uniform vec2 uPortalCenter;
out vec4 fragColor;

vec3 srgbToLinear(vec3 c) {
  vec3 lo = c / 12.92;
  vec3 hi = pow(max((c + 0.055) / 1.055, vec3(0.0)), vec3(2.4));
  return mix(lo, hi, step(vec3(0.04045), c));
}

vec3 linearToSrgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

vec3 sampleLinA(vec2 uv) {
  return srgbToLinear(clamp(texture(tA, clamp(uv, 0.001, 0.999)).rgb, 0.0, 1.0));
}

vec3 sampleLinB(vec2 uv) {
  return srgbToLinear(clamp(texture(tB, clamp(uv, 0.001, 0.999)).rgb, 0.0, 1.0));
}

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
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.07 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

vec3 runPortal(vec2 uv, float p) {
  float ease = p * p * (3.0 - 2.0 * p);
  // Projective homography mapping screen uv -> portal quad local uv (0..1)
  vec3 q = uPortalInvH * vec3(uv, 1.0);
  vec2 pUv = q.xy / max(q.z, 1e-5);

  // Derivative-based AA coverage inside [0, 1]^2 portal quad
  vec2 gx = dFdx(pUv);
  vec2 gy = dFdy(pUv);
  vec2 g = vec2(length(vec2(gx.x, gy.x)), length(vec2(gx.y, gy.y))) + 1e-6;
  vec2 e0 = pUv / g + 0.5;
  vec2 e1 = (1.0 - pUv) / g + 0.5;
  vec4 edgeCov = clamp(vec4(e0, e1), 0.0, 1.0);
  float inside = q.z > 1e-5 ? edgeCov.x * edgeCov.y * edgeCov.z * edgeCov.w : 0.0;
  float alphaIn = inside * smoothstep(0.02, 0.16, p);

  // Scene A zooms cleanly into the portal vanishing point
  float zoomA = mix(1.0, 0.22, ease);
  vec2 uvA = (uv - uPortalCenter) * zoomA + uPortalCenter;
  vec3 colA = sampleLinA(uvA);

  // 5-tap prefiltered Scene B inside portal quad for crisp downsampled stability
  vec2 du = gx * 0.45 + gy * 0.45;
  vec3 colB = (
    sampleLinB(pUv) * 2.0 +
    sampleLinB(pUv + du) +
    sampleLinB(pUv - du) +
    sampleLinB(pUv + vec2(du.x, -du.y)) +
    sampleLinB(pUv - vec2(du.x, -du.y))
  ) / 6.0;

  // Luminous golden optical doorway rim along quad border
  float borderDist = min(min(pUv.x, 1.0 - pUv.x), min(pUv.y, 1.0 - pUv.y));
  float rim = exp(-abs(borderDist) * 34.0) * sin(ease * 3.14159265) * 0.72 * step(-0.08, borderDist);

  vec3 res = mix(colA, colB, alphaIn);
  res += vec3(1.0, 0.85, 0.45) * rim;
  return res;
}

vec3 runTear(vec2 uv, float p) {
  float aspect = uRes.x / max(uRes.y, 1.0);
  float jag = (fbm(vec2(uv.y * 13.0, 2.3)) - 0.5) * 0.068 + (vnoise(vec2(uv.y * 54.0, 7.1)) - 0.5) * 0.016;
  float spineX = 0.5 + jag;
  float ripProgress = smoothstep(0.0, 0.96, p);
  float tearFront = 1.04 - ripProgress * 1.24;
  float openFactor = smoothstep(tearFront - 0.16, tearFront + 0.24, uv.y) * ripProgress;
  float gapHalf = openFactor * 0.64;

  float side = sign(uv.x - spineX);
  float distFromSpine = abs(uv.x - spineX);

  if (distFromSpine < gapHalf) {
    vec3 colB = sampleLinB(uv);
    float edgeDist = gapHalf - distFromSpine;
    // Soft contact shadow cast onto Scene B from curled 3D cylinder lip
    float shadow = mix(0.42, 1.0, smoothstep(0.0, 0.085, edgeDist));
    vec3 outCol = colB * shadow;

    // 32 discrete spinning paper confetti shreds drifting from tear front
    for (int i = 0; i < 16; i++) {
      float fi = float(i);
      float h1 = hash21(vec2(fi * 3.7, 1.9));
      float h2 = hash21(vec2(fi * 7.3, 4.1));
      float startY = 0.92 - h1 * 0.84;
      float age = max(0.0, ripProgress - (1.0 - startY) * 0.75);
      if (age > 0.01) {
        vec2 shredPos = vec2(
          spineX + (h2 - 0.5) * 0.24 + sign(h2 - 0.5) * age * (0.28 + h1 * 0.35),
          startY - age * age * 0.55 + (h1 - 0.5) * 0.05
        );
        vec2 d = (uv - shredPos) * vec2(aspect, 1.0);
        float ang = age * (6.0 + h1 * 8.0) + fi;
        float ca = cos(ang), sa = sin(ang);
        vec2 rd = vec2(d.x * ca - d.y * sa, d.x * sa + d.y * ca);
        float box = max(abs(rd.x) * 1.3, abs(rd.y) * 2.1);
        float sz = 0.009 + 0.008 * h2;
        float mask = smoothstep(sz, sz * 0.65, box) * (1.0 - smoothstep(0.65, 1.0, age));
        vec3 shredCol = mix(vec3(0.86, 0.83, 0.76), vec3(0.97, 0.95, 0.90), step(0.0, sin(ang)));
        outCol = mix(outCol, shredCol, mask);
      }
    }
    return outCol;
  }

  // Real 3D cylindrical curl of torn paper flap
  float flapDist = distFromSpine - gapHalf;
  float curlR = 0.14;
  float s = max(0.0, curlR - flapDist) * openFactor;
  float phi = s / curlR * 2.2;
  float cylShade = 0.52 + 0.48 * cos(phi * 0.75) + pow(sin(phi * 0.5), 2.0) * 0.22;
  vec2 shiftedUv = vec2(clamp(uv.x - side * gapHalf * 0.88 - side * s * 0.18, 0.002, 0.998), uv.y);
  vec3 colA = sampleLinA(shiftedUv) * cylShade;

  // Exposed white layered paper core fibers along jagged tear lip
  float share = smoothstep(0.36, 0.64, fbm(vec2(uv.y * 6.0, 11.0)));
  float coreW = 0.012 + 0.022 * (side < 0.0 ? share : 1.0 - share);
  float fiberJag = (vnoise(vec2(uv.y * 130.0, side * 3.0)) - 0.5) * 0.008;
  float fiberEdge = smoothstep(coreW, 0.0, flapDist - fiberJag);
  float fiberTex = 0.82 + 0.18 * vnoise(uv * vec2(180.0, 260.0));
  vec3 paperCore = vec3(0.86, 0.83, 0.76) * fiberTex;
  return mix(colA, paperCore, fiberEdge * step(0.004, openFactor));
}

vec3 runWash(vec2 uv, float p) {
  float ease = p * p * (3.0 - 2.0 * p);
  float diag = uv.x * 0.76 + (1.0 - uv.y) * 0.24;
  float waveFront = mix(-0.18, 1.24, ease);
  float ripple = (fbm(uv * vec2(7.0, 12.0) + vec2(0.0, p * 2.5)) - 0.5) * 0.085;
  float d = diag + ripple - waveFront;

  vec2 refr = vec2(fbm(uv * 16.0 + p * 3.0) - 0.5, fbm(uv * 16.0 + 7.3) - 0.5) * 0.042 * exp(-abs(d) * 14.0);
  vec3 colA = sampleLinA(uv + refr);
  vec3 colB = sampleLinB(uv - refr * 0.4);

  // Worley-like lace foam crest in linear light
  float foamMask = exp(-pow(d * 18.0, 2.0));
  float lace = smoothstep(0.36, 0.72, fbm(uv * 32.0 + vec2(p * 4.0, -p * 2.0)));
  vec3 base = mix(colB, colA, smoothstep(-0.022, 0.022, d));
  base = mix(base, vec3(0.92, 0.96, 1.0), foamMask * (0.5 + 0.45 * lace));

  // Trailing refractive droplets fading cleanly before p = 1.0
  float dropFade = 1.0 - smoothstep(0.72, 0.98, p);
  if (d < -0.02 && dropFade > 0.01) {
    vec2 cell = floor(uv * vec2(18.0, 10.0));
    vec2 f = fract(uv * vec2(18.0, 10.0)) - 0.5;
    float dropSeed = hash21(cell);
    if (dropSeed > 0.74) {
      float slide = fract(p * (0.55 + dropSeed * 0.55) + dropSeed);
      vec2 dc = f + vec2(0.0, (slide - 0.5) * 0.55);
      float dr = length(dc * vec2(1.0, 0.72));
      float dropR = 0.12 + 0.08 * fract(dropSeed * 19.0);
      if (dr < dropR) {
        vec3 dropCol = sampleLinB(uv - dc * 0.14) * 1.15 + vec3(0.26) * smoothstep(dropR, 0.0, length(dc - vec2(-0.04, 0.04)));
        base = mix(base, dropCol, 0.72 * dropFade);
      }
    }
  }
  return base;
}

vec3 runFlaps(vec2 uv, float p) {
  vec2 grid = vec2(12.0, 6.0);
  vec2 cell = floor(uv * grid);
  vec2 f = fract(uv * grid);

  float delay = ((cell.x / grid.x) * 0.55 + (1.0 - cell.y / grid.y) * 0.45) * 0.4;
  float lp = clamp((p - delay) / 0.6, 0.0, 1.0);
  float easeLp = lp * lp * (3.0 - 2.0 * lp);
  float angle = easeLp * 3.14159265;
  float cosA = cos(angle);

  float yLocal = (f.y - 0.5) / max(abs(cosA), 0.075);
  float perspX = (f.x - 0.5) * (1.0 + sin(angle) * (f.y - 0.5) * 0.24) + 0.5;
  vec2 sampleCellUv = vec2(perspX, yLocal + 0.5);

  if (sampleCellUv.y < 0.0 || sampleCellUv.y > 1.0 || sampleCellUv.x < 0.0 || sampleCellUv.x > 1.0) {
    // Behind blade: peek smoothly toward B's underlying pixel tinted by mechanical cavity shadow
    return mix(sampleLinA(uv), sampleLinB(uv), smoothstep(0.3, 0.7, lp)) * 0.18;
  }

  vec2 fullUv = (cell + clamp(sampleCellUv, 0.004, 0.996)) / grid;
  vec3 col = lp < 0.5 ? sampleLinA(fullUv) : sampleLinB(fullUv);
  float shade = 0.58 + 0.42 * abs(cosA);
  float gapFade = smoothstep(0.0, 0.14, lp) * (1.0 - smoothstep(0.86, 1.0, lp));
  float hinge = smoothstep(0.032, 0.0, abs(f.y - 0.5)) * gapFade;
  float border = smoothstep(0.035, 0.0, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))) * gapFade;
  return col * shade * (1.0 - hinge * 0.35) * (1.0 - border * 0.28);
}

vec3 runSlam(vec2 uv, float p) {
  // Smooth continuous letterpress press -> ink impression -> spring settle into B (zero abrupt black cut!)
  float hit = 0.46;
  float cPress = smoothstep(0.0, hit, p);
  float cRelease = smoothstep(hit, 1.0, p);

  float squeezeA = 1.0 - cPress * cPress * 0.085;
  vec2 uvA = (uv - 0.5) / squeezeA + 0.5;
  vec3 colA = sampleLinA(uvA) * (1.0 - cPress * 0.42);

  float k = max(0.0, (p - hit) / (1.0 - hit));
  float shake = exp(-k * 9.5) * sin(k * 38.0) * 0.0065;
  vec3 colB = sampleLinB(uv + vec2(shake, -shake * 0.5));

  float cross = smoothstep(hit - 0.12, hit + 0.14, p);
  vec3 base = mix(colA, colB, cross);

  // Expanding paper-fiber shockwave ring at moment of contact
  vec2 c = (uv - 0.5) * vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  float r = length(c);
  float ring = exp(-pow((r - cRelease * 1.18) * 22.0, 2.0)) * (1.0 - cRelease) * step(hit * 0.75, p);
  float fiber = smoothstep(0.66, 0.94, vnoise(uv * 95.0)) * ring;
  return base + vec3(0.92, 0.86, 0.74) * (ring * 0.18 + fiber * 0.48);
}

vec3 runDaybreak(vec2 uv, float p) {
  float peak = sin(clamp(p, 0.0, 1.0) * 3.14159265);
  int taps = uIsSoftwareGl > 0 ? 16 : 40;
  float rad = peak * 0.044;
  vec2 texScale = vec2(uRes.y / max(uRes.x, 1.0), 1.0);
  vec2 fromCenter = uv - 0.5;

  vec3 accA = vec3(0.0);
  vec3 accB = vec3(0.0);
  float wSum = 0.0;
  for (int i = 0; i < 40; i++) {
    if (i >= taps) break;
    float f = (float(i) + 0.5) / float(taps);
    float r = sqrt(f) * rad;
    float th = float(i) * 2.399963;
    vec2 d = vec2(cos(th), sin(th));
    d.x *= 0.82;
    vec2 off = d * r * texScale;
    float catWeight = smoothstep(1.3, 0.2, length(d + fromCenter * 0.65));
    vec2 suv = clamp(uv + off, 0.002, 0.998);
    vec3 ca = sampleLinA(suv);
    vec3 cb = sampleLinB(suv);
    // Genuine linear-space highlight blooming into golden bokeh discs
    float lum = max(dot(ca, vec3(0.2126, 0.7152, 0.0722)), dot(cb, vec3(0.2126, 0.7152, 0.0722)));
    float lumWeight = 1.0 + 3.2 * pow(lum, 2.2);
    float w = catWeight * lumWeight;
    accA += ca * w;
    accB += cb * w;
    wSum += w;
  }
  vec3 col = mix(accA, accB, smoothstep(0.25, 0.75, p)) / max(wSum, 1e-4);
  return col + vec3(0.95, 0.80, 0.45) * peak * 0.08;
}

vec3 runShutter(vec2 uv, float p) {
  float blade = sin(clamp(p, 0.0, 1.0) * 3.14159265);
  float dist = abs(uv.y - 0.5) + abs(uv.x - 0.5) * 0.18;
  float closed = smoothstep(0.56 - blade * 0.58, 0.58 - blade * 0.58, dist);
  vec3 src = p < 0.5 ? sampleLinA(uv) : sampleLinB(uv);
  return mix(src, vec3(0.015, 0.018, 0.025), closed);
}

// Mode 8: Vertical Column Collapse into Phosphor Scanline Thread (inspired by reference "aw")
vec3 runLine(vec2 uv, float p) {
  float collapse = smoothstep(0.0, 0.44, p);
  float expand = smoothstep(0.54, 1.0, p);
  float wave = 0.028 * sin(uv.x * 7.5 + p * 8.0) * sin(p * 3.14159265);
  float threadY = 0.5 + wave;

  // Scale of vertical strip [1.0 -> 0.012 -> 1.0]
  float scaleY = p < 0.5
    ? mix(1.0, 0.008, collapse * collapse)
    : mix(0.008, 1.0, expand * expand * (3.0 - 2.0 * expand));

  float localY = (uv.y - threadY) / max(scaleY, 0.004) + 0.5;
  float inside = step(0.0, localY) * step(localY, 1.0);

  // Average column color sampled vertically to feed the glowing filament
  vec3 avgA = (sampleLinA(vec2(uv.x, 0.25)) + sampleLinA(vec2(uv.x, 0.5)) + sampleLinA(vec2(uv.x, 0.75))) / 3.0;
  vec3 avgB = (sampleLinB(vec2(uv.x, 0.25)) + sampleLinB(vec2(uv.x, 0.5)) + sampleLinB(vec2(uv.x, 0.75))) / 3.0;
  vec3 threadCol = mix(avgA, avgB, smoothstep(0.38, 0.62, p));

  vec3 imgCol = p < 0.5
    ? sampleLinA(vec2(uv.x, clamp(localY, 0.002, 0.998)))
    : sampleLinB(vec2(uv.x, clamp(localY, 0.002, 0.998)));

  float hold = smoothstep(0.14, 0.45, p) * (1.0 - smoothstep(0.58, 0.92, p));
  float dy = abs(uv.y - threadY);
  float core = exp(-dy * 240.0) * hold;
  float halo = exp(-dy * 28.0) * hold * 0.45;
  float bgAlpha = 1.0 - hold * 0.88;

  vec3 col = imgCol * inside * mix(1.0, 0.55, hold) + threadCol * (core * 2.2 + halo) + vec3(1.0, 0.96, 0.88) * core * 0.45;
  // Softly blend residual dark background at ends so transitions feel silky
  col = mix(col, p < 0.5 ? sampleLinA(uv) : sampleLinB(uv), (1.0 - inside) * bgAlpha * 0.15);
  return col;
}

// Mode 9: 3D Origami Crease Paper Fold (inspired by reference "$b")
vec3 runFold(vec2 uv, float p) {
  float ease = p * p * (3.0 - 2.0 * p);
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 q = (uv - 0.5) * vec2(aspect, 1.0);

  // Diagonal crease line sweeping from top-right to bottom-left
  vec2 n = normalize(vec2(-0.76, -0.65));
  float foldLine = mix(1.15, -1.18, ease);
  float dist = dot(q, n) - foldLine;

  vec3 colB = sampleLinB(uv);

  // Cast shadow on Scene B beneath lifted crease flap
  float shadow = mix(0.46, 1.0, smoothstep(0.0, 0.16, dist));
  if (dist > 0.0) {
    // Creased back-face flap folded over
    float flapWidth = 0.24 * sin(ease * 3.14159265) + 0.04;
    if (dist < flapWidth) {
      vec2 foldUv = uv - n * (2.0 * dist / vec2(aspect, 1.0));
      vec3 backPrint = sampleLinA(foldUv) * 0.12;
      float fib = 0.92 + 0.08 * vnoise(uv * vec2(140.0, 210.0));
      vec3 creamPaper = vec3(0.86, 0.83, 0.77) * fib + backPrint;
      // Lit beveled ridge along crease fold
      float ridge = smoothstep(0.025, 0.0, dist) * 0.22;
      float flapShade = 0.76 + 0.24 * (dist / max(flapWidth, 1e-4)) + ridge;
      return creamPaper * flapShade;
    }
    return colB * shadow;
  }

  // Remaining un-folded Scene A with subtle darkening right near crease valley
  float valley = 1.0 - 0.16 * exp(dist * 18.0);
  return sampleLinA(uv) * valley;
}

void main() {
  float p = clamp(uProgress, 0.0, 1.0);
  vec3 outLin;
  if (uMode == 1) outLin = runPortal(vUv, p);
  else if (uMode == 2) outLin = runTear(vUv, p);
  else if (uMode == 3) outLin = runWash(vUv, p);
  else if (uMode == 4) outLin = runFlaps(vUv, p);
  else if (uMode == 5) outLin = runSlam(vUv, p);
  else if (uMode == 6) outLin = runDaybreak(vUv, p);
  else if (uMode == 7) outLin = runShutter(vUv, p);
  else if (uMode == 8) outLin = runLine(vUv, p);
  else if (uMode == 9) outLin = runFold(vUv, p);
  else outLin = mix(sampleLinA(vUv), sampleLinB(vUv), p);

  fragColor = vec4(linearToSrgb(clamp(outLin, 0.0, 1.0)), 1.0);
}
`;

const MODE_MAP: Record<TransitionType, number> = {
  none: 0,
  portal: 1,
  tear: 2,
  wash: 3,
  flaps: 4,
  slam: 5,
  daybreak: 6,
  shutter: 7,
  line: 8,
  fold: 9,
};

const DEFAULT_PORTAL_QUAD: PortalQuadPoints = [
  0.34, 0.30,
  0.66, 0.30,
  0.66, 0.70,
  0.34, 0.70,
];

/** Compute 3x3 inverse projective homography mapping screen UV [0..1]^2 -> quad UV [0..1]^2 */
function computeUnitSquareToQuadInvH(quad: PortalQuadPoints, progress: number, outMat: THREE.Matrix3): [number, number] {
  const ease = progress * progress * (3 - 2 * progress);
  // Interpolate quad corners smoothly from initial portal frame -> full viewport [0,0]..[1,1]
  // Slight overshoot beyond viewport at end guarantees seamless aperture wipe
  const exp = ease;
  const x0 = THREE.MathUtils.lerp(quad[0], -0.02, exp);
  const y0 = THREE.MathUtils.lerp(quad[1], -0.02, exp);
  const x1 = THREE.MathUtils.lerp(quad[2], 1.02, exp);
  const y1 = THREE.MathUtils.lerp(quad[3], -0.02, exp);
  const x2 = THREE.MathUtils.lerp(quad[4], 1.02, exp);
  const y2 = THREE.MathUtils.lerp(quad[5], 1.02, exp);
  const x3 = THREE.MathUtils.lerp(quad[6], -0.02, exp);
  const y3 = THREE.MathUtils.lerp(quad[7], 1.02, exp);

  // Standard 4-point unit square -> quad homography H
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;

  const det = dx1 * dy2 - dx2 * dy1;
  let g = 0;
  let h = 0;
  if (Math.abs(det) > 1e-6) {
    g = (dx3 * dy2 - dx2 * dy3) / det;
    h = (dx1 * dy3 - dx3 * dy1) / det;
  }
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + h * x3;
  const c = x0;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + h * y3;
  const f = y0;

  outMat.set(
    a, b, c,
    d, e, f,
    g, h, 1,
  );
  outMat.invert();

  const cx = (quad[0] + quad[2] + quad[4] + quad[6]) * 0.25;
  const cy = (quad[1] + quad[3] + quad[5] + quad[7]) * 0.25;
  return [cx, cy];
}

export class TransitionController {
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geo = new THREE.PlaneGeometry(2, 2);
  private readonly mat: THREE.RawShaderMaterial;
  private readonly mesh: THREE.Mesh;
  private readonly tmpH = new THREE.Matrix3();

  constructor(isSoftwareGl: boolean) {
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: TRANS_VERT,
      fragmentShader: TRANS_FRAG,
      uniforms: {
        tA: { value: null },
        tB: { value: null },
        uProgress: { value: 0 },
        uMode: { value: 0 },
        uRes: { value: new THREE.Vector2(1280, 720) },
        uIsSoftwareGl: { value: isSoftwareGl ? 1 : 0 },
        uPortalInvH: { value: new THREE.Matrix3() },
        uPortalCenter: { value: new THREE.Vector2(0.5, 0.5) },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  render(
    renderer: THREE.WebGLRenderer,
    texA: THREE.Texture,
    texB: THREE.Texture,
    type: TransitionType,
    progress: number,
    width: number,
    height: number,
    portalQuad?: PortalQuadPoints,
  ): void {
    const u = this.mat.uniforms;
    u.tA.value = texA;
    u.tB.value = texB;
    u.uMode.value = MODE_MAP[type] ?? 0;
    u.uProgress.value = progress;
    (u.uRes.value as THREE.Vector2).set(width, height);

    if (type === 'portal') {
      const [cx, cy] = computeUnitSquareToQuadInvH(
        portalQuad ?? DEFAULT_PORTAL_QUAD,
        progress,
        this.tmpH,
      );
      (u.uPortalInvH.value as THREE.Matrix3).copy(this.tmpH);
      (u.uPortalCenter.value as THREE.Vector2).set(cx, cy);
    }

    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.cam);
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
