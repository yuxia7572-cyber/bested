import * as THREE from 'three';
import {
  clamp,
  evalCrisisTremor,
  evalHandDrawnBoil,
  evalPosterizeJitter,
  hash1i,
} from './dynamics';

/**
 * Refactored 3-Tier Cinema Sculpted Typography Engine (S3 + 2.5D Extruded Metallic Badges + .in3D()).
 * Uses real self-hosted @fontsource WOFF2 Chinese + Mono fonts — zero Microsoft YaHei hacks, zero SimSun!
 */

export type FontPresetId = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6';

export type SculptMode =
  | 'flat'
  | 'bevel_gold'
  | 'bevel_crimson'
  | 'bevel_cyan'
  | 'sticker_poster'
  | 'ink_press';

export type LivingMotionMode = 'none' | 'boil' | 'tremor' | 'posterize';

export type EmblemKind =
  | 'none'
  | 'seal'
  | 'target'
  | 'shield'
  | 'arrow_up'
  | 'spark'
  | 'dna'
  | 'globe'
  | 'lock_open'
  | 'key';

export interface FontSpec {
  id: FontPresetId;
  family: string;
  weight: number;
  letterSpacingEm: number;
  lineHeight: number;
}

export const FONT_PRESETS: Record<FontPresetId, FontSpec> = {
  // F1: Chunky geometric monumental display (ZCOOL QingKe HuangYou)
  F1: {
    id: 'F1',
    family: "'ZCOOL QingKe HuangYou', 'Noto Sans SC', sans-serif",
    weight: 400,
    letterSpacingEm: 0.04,
    lineHeight: 1.12,
  },
  // F2: Hand-sculpted chunky poster display (ZCOOL KuaiLe — 《捷径派/财富密码》 impact)
  F2: {
    id: 'F2',
    family: "'ZCOOL KuaiLe', 'ZCOOL QingKe HuangYou', 'Noto Sans SC', sans-serif",
    weight: 400,
    letterSpacingEm: 0.05,
    lineHeight: 1.15,
  },
  // F3: High-editorial modern Ming serif (Noto Serif SC — strictly replaces banned SimSun)
  F3: {
    id: 'F3',
    family: "'Noto Serif SC', serif",
    weight: 900,
    letterSpacingEm: 0.06,
    lineHeight: 1.25,
  },
  // F4: Razor-sharp Swiss grotesque (Noto Sans SC Heavy/Bold)
  F4: {
    id: 'F4',
    family: "'Noto Sans SC', sans-serif",
    weight: 900,
    letterSpacingEm: 0.01,
    lineHeight: 1.24,
  },
  // F5: Precision tabular monospace (JetBrains Mono Bold)
  F5: {
    id: 'F5',
    family: "'JetBrains Mono', 'Noto Sans SC', monospace",
    weight: 700,
    letterSpacingEm: 0.02,
    lineHeight: 1.18,
  },
  // F6: Expressive brush calligraphy (Ma Shan Zheng)
  F6: {
    id: 'F6',
    family: "'Ma Shan Zheng', 'Noto Serif SC', serif",
    weight: 400,
    letterSpacingEm: 0.08,
    lineHeight: 1.2,
  },
};

let fontsPreloaded = false;

/** Actively force-load every bundled WOFF2 font face so Canvas2D never falls back to system fonts */
export async function ensureCinemaFontsReady(): Promise<void> {
  if (fontsPreloaded || typeof document === 'undefined' || !document.fonts) return;
  const probes = [
    "400 48px 'ZCOOL QingKe HuangYou'",
    "400 48px 'ZCOOL KuaiLe'",
    "400 48px 'Ma Shan Zheng'",
    "700 48px 'Noto Serif SC'",
    "900 48px 'Noto Serif SC'",
    "300 48px 'Noto Sans SC'",
    "700 48px 'Noto Sans SC'",
    "900 48px 'Noto Sans SC'",
    "700 48px 'JetBrains Mono'",
  ];
  await Promise.allSettled(probes.map((p) => document.fonts.load(p, '上海商帅2026大健康AI出海69.2%')));
  await document.fonts.ready;
  fontsPreloaded = true;
}

/** Draw bespoke crisp SVG-grade vector emblems onto a Canvas2D context */
export function drawVectorEmblem(
  ctx: CanvasRenderingContext2D,
  kind: EmblemKind,
  cx: number,
  cy: number,
  size: number,
  accentColor: string,
): void {
  if (kind === 'none') return;
  ctx.save();
  ctx.translate(cx, cy);
  const r = size * 0.48;

  if (kind === 'seal') {
    // Traditional vermilion carved square stamp (印章) with subtle ink bleed corners
    ctx.fillStyle = '#C8281E';
    ctx.beginPath();
    ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.14);
    ctx.fill();
    ctx.strokeStyle = '#FAF9F5';
    ctx.lineWidth = Math.max(2, size * 0.065);
    ctx.strokeRect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56);
    ctx.fillStyle = '#FAF9F5';
    ctx.font = `900 ${Math.round(size * 0.36)}px 'Noto Serif SC', serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('商', -r * 0.34, -r * 0.3);
    ctx.fillText('帅', r * 0.34, -r * 0.3);
    ctx.fillText('上', -r * 0.34, r * 0.32);
    ctx.fillText('海', r * 0.34, r * 0.32);
  } else if (kind === 'target') {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(2.5, size * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 1.1, 0);
    ctx.lineTo(-r * 0.55, 0);
    ctx.moveTo(r * 0.55, 0);
    ctx.lineTo(r * 1.1, 0);
    ctx.moveTo(0, -r * 1.1);
    ctx.lineTo(0, -r * 0.55);
    ctx.moveTo(0, r * 0.55);
    ctx.lineTo(0, r * 1.1);
    ctx.stroke();
  } else if (kind === 'shield') {
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.95);
    ctx.lineTo(r * 0.85, -r * 0.55);
    ctx.lineTo(r * 0.72, r * 0.25);
    ctx.quadraticCurveTo(0, r * 1.0, 0, r * 1.0);
    ctx.quadraticCurveTo(0, r * 1.0, -r * 0.72, r * 0.25);
    ctx.lineTo(-r * 0.85, -r * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(2.5, size * 0.09);
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, 0.05 * r);
    ctx.lineTo(-r * 0.06, r * 0.34);
    ctx.lineTo(r * 0.42, -r * 0.28);
    ctx.stroke();
  } else if (kind === 'arrow_up') {
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.26);
    ctx.fill();
    ctx.strokeStyle = '#09171C';
    ctx.lineWidth = Math.max(3, size * 0.12);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, r * 0.42);
    ctx.lineTo(r * 0.4, -r * 0.42);
    ctx.moveTo(-r * 0.1, -r * 0.42);
    ctx.lineTo(r * 0.4, -r * 0.42);
    ctx.lineTo(r * 0.4, r * 0.08);
    ctx.stroke();
  } else if (kind === 'spark') {
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r * 0.96 : r * 0.3;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'dna') {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(2.5, size * 0.09);
    ctx.beginPath();
    for (let i = -8; i <= 8; i++) {
      const y = (i / 8) * r * 0.9;
      const x = Math.sin(i * 0.45) * r * 0.48;
      if (i === -8) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.beginPath();
    for (let i = -8; i <= 8; i++) {
      const y = (i / 8) * r * 0.9;
      const x = -Math.sin(i * 0.45) * r * 0.48;
      if (i === -8) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (kind === 'globe') {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(2, size * 0.075);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.42, r * 0.85, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, 0);
    ctx.lineTo(r * 0.85, 0);
    ctx.stroke();
  } else if (kind === 'lock_open') {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(2.5, size * 0.09);
    ctx.beginPath();
    ctx.arc(0, -r * 0.25, r * 0.42, Math.PI, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(-r * 0.65, -r * 0.1, r * 1.3, r * 0.95, r * 0.18);
    ctx.fill();
  } else if (kind === 'key') {
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(2.5, size * 0.1);
    ctx.beginPath();
    ctx.arc(-r * 0.35, 0, r * 0.38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.03, 0);
    ctx.lineTo(r * 0.9, 0);
    ctx.moveTo(r * 0.55, 0);
    ctx.lineTo(r * 0.55, r * 0.32);
    ctx.moveTo(r * 0.82, 0);
    ctx.lineTo(r * 0.82, r * 0.32);
    ctx.stroke();
  }
  ctx.restore();
}

export interface SculptedBlockSpec {
  id: string;
  text: string;
  x: number; // Virtual 1920x1080 center/anchor X
  y: number; // Virtual 1920x1080 center/anchor Y
  size: number; // Virtual px
  font?: FontPresetId;
  weight?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  sculpt?: SculptMode;
  motion?: LivingMotionMode;
  motionIntensity?: number;
  emblem?: EmblemKind;
  emblemSide?: 'left' | 'right';
  emblemColor?: string;
  badgeFill?: string; // Optional crisp structural plate behind text (non-generic, sharp industrial/editorial frame)
  badgeBorder?: string;
  maxWidth?: number;
  alpha?: number;
  blur?: number; // Optical Vogel disk blur radius in virtual px
  scaleX?: number;
  scaleY?: number;
  rotationRad?: number;
  sweep?: number; // 0..1 metallic highlight sweep
  visible?: boolean;
}

interface CachedBlockTex {
  key: string;
  texture: THREE.CanvasTexture;
  widthPx: number;
  heightPx: number;
  padPx: number;
  lastUsedFrame: number;
}

const S3_CARD_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
uniform mat4 uProj;
uniform vec4 uRect;    // (cx, cy, halfW, halfH) in virtual 1920x1080 coords
uniform vec4 uTransform; // (scaleX, scaleY, rotRad, skewX)
out vec2 vUv;

void main() {
  vec2 p = vec2(position.x, -position.y) * uRect.zw * 2.0;
  p.x += p.y * uTransform.w;
  p *= uTransform.xy;
  float c = cos(uTransform.z);
  float s = sin(uTransform.z);
  vec2 rp = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  vec2 world = uRect.xy + rp;
  vUv = uv;
  gl_Position = uProj * vec4(world, 0.0, 1.0);
}
`;

/**
 * Fragment shader implementing:
 * - 28-sample golden-angle (2.399963 rad) Vogel Disk optical bokeh focus-pull strictly inside [0, 1]
 * - 9fps fragment UV organic ink boil
 * - 24Hz crisis chromatic RGB split (±1.6px)
 * - Dynamic diagonal metallic specular sheen sweep on sculpted badges
 */
const S3_CARD_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tMap;
uniform vec2 uTexel;
uniform float uAlpha;
uniform float uBlurPx;
uniform float uTime;
uniform float uBoil;
uniform float uChromaPx;
uniform float uSweep;
uniform float uMetallic;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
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

vec4 sampleClamped(vec2 uv) {
  if (any(lessThan(uv, vec2(0.002))) || any(greaterThan(uv, vec2(0.998)))) {
    return vec4(0.0);
  }
  return texture(tMap, uv);
}

void main() {
  vec2 uv = vUv;

  // 9fps organic hand-drawn edge boil
  if (uBoil > 0.01) {
    float step9 = floor(uTime * 9.0);
    float nx = vnoise(uv * 22.0 + vec2(step9 * 1.73, step9 * 0.91)) - 0.5;
    float ny = vnoise(uv * 22.0 + vec2(step9 * 2.11 + 11.3, step9 * 1.37)) - 0.5;
    uv += vec2(nx, ny) * uTexel * 1.15 * uBoil;
  }

  vec4 col;
  if (uBlurPx < 0.45) {
    if (uChromaPx > 0.05) {
      vec2 shift = vec2(uChromaPx * uTexel.x, 0.0);
      vec4 cr = sampleClamped(uv - shift);
      vec4 cg = sampleClamped(uv);
      vec4 cb = sampleClamped(uv + shift);
      col = vec4(cr.r, cg.g, cb.b, max(cg.a, max(cr.a, cb.a) * 0.85));
    } else {
      col = sampleClamped(uv);
    }
  } else {
    // 28-sample golden-angle Vogel disk optical bokeh focus-pull
    vec4 acc = vec4(0.0);
    float wSum = 0.0;
    for (int i = 0; i < 28; i++) {
      float f = (float(i) + 0.5) / 28.0;
      float r = sqrt(f) * uBlurPx;
      float th = float(i) * 2.399963;
      float w = exp(-1.95 * f);
      vec2 off = vec2(cos(th), sin(th)) * r * uTexel;
      acc += sampleClamped(uv + off) * w;
      wSum += w;
    }
    col = acc / max(wSum, 1e-4);
  }

  // Diagonal metallic specular sheen sweep across sculpted glyphs
  if (uMetallic > 0.5 && col.a > 0.15) {
    float diag = uv.x * 0.85 + uv.y * 0.35;
    float band = exp(-pow((diag - (uSweep * 1.6 - 0.25)) * 9.0, 2.0));
    col.rgb += vec3(1.0, 0.97, 0.88) * band * 0.38 * col.a;
  }

  col.a *= uAlpha;
  if (col.a < 0.004) discard;
  fragColor = col;
}
`;

function renderSculptedBlockCanvas(
  spec: SculptedBlockSpec,
  supersample: number,
): { canvas: HTMLCanvasElement; widthPx: number; heightPx: number; padPx: number } {
  const fontSpec = FONT_PRESETS[spec.font ?? 'F4'];
  const weight = spec.weight ?? fontSpec.weight;
  const fontSize = spec.size;
  const padPx = Math.ceil(fontSize * 0.45 + 24);
  const scale = clamp(supersample, 1.25, 3.0);

  const lines = spec.text.split('\n');
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d')!;
  mCtx.font = `${weight} ${fontSize}px ${fontSpec.family}`;

  let maxLineW = 0;
  for (const line of lines) {
    const w = mCtx.measureText(line).width + line.length * fontSize * fontSpec.letterSpacingEm;
    if (w > maxLineW) maxLineW = w;
  }

  const emblemSpace = spec.emblem && spec.emblem !== 'none' ? fontSize * 1.28 : 0;
  const lineH = fontSize * fontSpec.lineHeight;
  const contentW = Math.max(40, Math.ceil(maxLineW + emblemSpace));
  const contentH = Math.max(fontSize, Math.ceil(lines.length * lineH));

  const badgePadX = spec.badgeFill ? Math.ceil(fontSize * 0.55) : 0;
  const badgePadY = spec.badgeFill ? Math.ceil(fontSize * 0.32) : 0;
  const widthPx = contentW + badgePadX * 2 + padPx * 2;
  const heightPx = contentH + badgePadY * 2 + padPx * 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(4, Math.ceil(widthPx * scale));
  canvas.height = Math.max(4, Math.ceil(heightPx * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // Organic cinema atmospheric mist halo + delicate fading architectural hairlines (ZERO stiff UI boxes!)
  if (spec.badgeFill) {
    const bx = padPx * 0.4;
    const by = padPx * 0.55;
    const bw = widthPx - padPx * 0.8;
    const bh = heightPx - padPx * 1.1;
    ctx.save();

    // Properly detect light vs dark backdrop fills (hex or rgb/rgba)
    const f = spec.badgeFill.trim().toLowerCase();
    let isLight = false;
    const rgbaMatch = f.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (rgbaMatch) {
      const lum = Number(rgbaMatch[1]) + Number(rgbaMatch[2]) + Number(rgbaMatch[3]);
      isLight = lum > 420;
    } else if (f.startsWith('#')) {
      const hex = f.slice(1);
      const r = parseInt(hex.length === 3 ? hex[0] + hex[0] : hex.slice(0, 2), 16) || 0;
      const g = parseInt(hex.length === 3 ? hex[1] + hex[1] : hex.slice(2, 4), 16) || 0;
      const b = parseInt(hex.length === 3 ? hex[2] + hex[2] : hex.slice(4, 6), 16) || 0;
      isLight = r + g + b > 420;
    }

    // Soft elliptical radial glow (feathered both horizontally AND vertically — zero hard box edges!)
    ctx.translate(bx + bw * 0.5, by + bh * 0.5);
    ctx.scale(bw * 0.54, bh * 0.62);
    const rGrad = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1.0);
    if (isLight) {
      rGrad.addColorStop(0.0, 'rgba(255, 252, 245, 0.68)');
      rGrad.addColorStop(0.55, 'rgba(255, 252, 245, 0.36)');
      rGrad.addColorStop(1.0, 'rgba(255, 252, 245, 0.0)');
    } else {
      rGrad.addColorStop(0.0, 'rgba(6, 10, 18, 0.52)');
      rGrad.addColorStop(0.58, 'rgba(6, 10, 18, 0.28)');
      rGrad.addColorStop(1.0, 'rgba(6, 10, 18, 0.0)');
    }
    ctx.fillStyle = rGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 1.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Delicate fading museum hairline rule beneath text (never a closed rectangle!)
    if (spec.badgeBorder) {
      ctx.save();
      const lineColor = spec.badgeBorder;
      const lineGrad = ctx.createLinearGradient(bx + bw * 0.1, 0, bx + bw * 0.9, 0);
      lineGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
      lineGrad.addColorStop(0.25, lineColor);
      lineGrad.addColorStop(0.75, lineColor);
      lineGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.strokeStyle = lineGrad;
      ctx.globalAlpha = 0.62;
      ctx.lineWidth = Math.max(1.2, fontSize * 0.025);
      ctx.beginPath();
      ctx.moveTo(bx + bw * 0.1, by + bh - 2);
      ctx.lineTo(bx + bw * 0.9, by + bh - 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.font = `${weight} ${fontSize}px ${fontSpec.family}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const align = spec.align ?? 'center';
  const sculpt = spec.sculpt ?? 'flat';
  const baseColor = spec.color ?? '#FFFFFF';
  const emblemOnLeft = spec.emblemSide !== 'right';

  // Helper to draw tracked text line at (tx, ty)
  const drawTrackedText = (
    line: string,
    tx: number,
    ty: number,
    mode: 'fill' | 'stroke',
  ) => {
    const spacing = fontSize * fontSpec.letterSpacingEm;
    if (Math.abs(spacing) < 0.2) {
      if (mode === 'fill') ctx.fillText(line, tx, ty);
      else ctx.strokeText(line, tx, ty);
      return;
    }
    let cx = tx;
    for (const ch of line) {
      if (mode === 'fill') ctx.fillText(ch, cx, ty);
      else ctx.strokeText(ch, cx, ty);
      cx += ctx.measureText(ch).width + spacing;
    }
  };

  const startY = padPx + badgePadY + lineH * 0.5;
  const textOriginX = padPx + badgePadX + (emblemSpace > 0 && emblemOnLeft ? emblemSpace : 0);

  // Draw optional vector emblem
  if (spec.emblem && spec.emblem !== 'none') {
    const emblemX = emblemOnLeft
      ? padPx + badgePadX + fontSize * 0.52
      : widthPx - padPx - badgePadX - fontSize * 0.52;
    const emblemY = heightPx * 0.5;
    drawVectorEmblem(
      ctx,
      spec.emblem,
      emblemX,
      emblemY,
      fontSize * 0.96,
      spec.emblemColor ?? baseColor,
    );
  }

  // Detect whether text color itself is dark ink (for soft ivory aura vs dark cinema drop shadow)
  const bc = baseColor.toLowerCase();
  const isDarkInk =
    bc.startsWith('#0') ||
    bc.startsWith('#1') ||
    bc.startsWith('#2') ||
    bc.startsWith('#3') ||
    bc.startsWith('#4') ||
    bc.startsWith('#5') ||
    bc.startsWith('#7') ||
    bc.startsWith('#9a') ||
    bc.startsWith('#b9');

  lines.forEach((line, idx) => {
    const lineW = ctx.measureText(line).width + line.length * fontSize * fontSpec.letterSpacingEm;
    const innerTextAreaW = contentW - emblemSpace;
    let tx = textOriginX;
    if (align === 'center') tx = textOriginX + (innerTextAreaW - lineW) * 0.5;
    else if (align === 'right') tx = textOriginX + (innerTextAreaW - lineW);
    const ty = startY + idx * lineH;

    if (sculpt === 'flat') {
      ctx.save();
      ctx.shadowColor = isDarkInk ? 'rgba(255, 252, 244, 0.72)' : 'rgba(4, 8, 16, 0.78)';
      ctx.shadowBlur = Math.max(8, fontSize * 0.28);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = isDarkInk ? 1 : Math.max(2, fontSize * 0.05);
      ctx.fillStyle = baseColor;
      drawTrackedText(line, tx, ty, 'fill');
      ctx.restore();
    } else if (sculpt === 'ink_press') {
      // Subtle warm paper letterpress emboss + deep carbon ink
      ctx.save();
      ctx.shadowColor = 'rgba(255, 250, 240, 0.75)';
      ctx.shadowBlur = Math.max(6, fontSize * 0.18);
      ctx.fillStyle = 'rgba(255, 250, 240, 0.55)';
      drawTrackedText(line, tx + 0.9, ty + 1.3, 'fill');
      ctx.fillStyle = baseColor;
      drawTrackedText(line, tx, ty, 'fill');
      ctx.restore();
    } else {
      // Genuine 2.5D multi-layer sculpted extrusion + metallic/enamel gradient + double sticker outline
      const extrudeSteps = sculpt === 'sticker_poster' ? 14 : 12;
      const stepDx = sculpt === 'sticker_poster' ? 0.55 : 0.45;
      const stepDy = sculpt === 'sticker_poster' ? 0.85 : 0.72;
      const outerStrokeW = Math.max(4, fontSize * (sculpt === 'sticker_poster' ? 0.16 : 0.12));
      const innerStrokeW = Math.max(2, fontSize * 0.05);

      let extrudeBottom = '#120C06';
      let extrudeTop = '#4E3412';
      let outerStroke = '#0C0906';
      let innerStroke = 'rgba(255, 248, 226, 0.92)';
      let gradStops: Array<[number, string]> = [
        [0.0, '#FFF8DF'],
        [0.34, '#F5CE74'],
        [0.62, '#D49A34'],
        [1.0, '#8A5A12'],
      ];

      if (sculpt === 'bevel_crimson') {
        extrudeBottom = '#24040C';
        extrudeTop = '#7A0D25';
        outerStroke = '#120307';
        innerStroke = 'rgba(255, 232, 238, 0.92)';
        gradStops = [
          [0.0, '#FFF1F3'],
          [0.25, '#FF4D6D'],
          [0.65, '#DC143C'],
          [1.0, '#880820'],
        ];
      } else if (sculpt === 'bevel_cyan') {
        extrudeBottom = '#031522';
        extrudeTop = '#074C68';
        outerStroke = '#04121B';
        innerStroke = 'rgba(224, 252, 255, 0.95)';
        gradStops = [
          [0.0, '#F0FDFF'],
          [0.32, '#5EEBFF'],
          [0.68, '#00B8D9'],
          [1.0, '#006B8F'],
        ];
      } else if (sculpt === 'sticker_poster') {
        extrudeBottom = '#0A0B0E';
        extrudeTop = '#222630';
        outerStroke = '#090A0D';
        innerStroke = '#FFFFFF';
        gradStops = [
          [0.0, '#FFFFFF'],
          [0.35, baseColor],
          [1.0, baseColor],
        ];
      }

      // 1. Deep soft contact drop shadow beneath extrusion
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
      ctx.shadowBlur = fontSize * 0.22;
      ctx.shadowOffsetX = extrudeSteps * stepDx + 2;
      ctx.shadowOffsetY = extrudeSteps * stepDy + 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = outerStroke;
      ctx.lineWidth = outerStrokeW;
      drawTrackedText(line, tx, ty, 'stroke');
      ctx.restore();

      // 2. Multi-step 3D directional extrusion thickness layers (back -> front)
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (let s = extrudeSteps; s >= 1; s--) {
        const ratio = 1 - s / extrudeSteps;
        const ox = tx + s * stepDx;
        const oy = ty + s * stepDy;
        ctx.strokeStyle = ratio < 0.45 ? extrudeBottom : extrudeTop;
        ctx.lineWidth = outerStrokeW;
        drawTrackedText(line, ox, oy, 'stroke');
        ctx.fillStyle = ratio < 0.45 ? extrudeBottom : extrudeTop;
        drawTrackedText(line, ox, oy, 'fill');
      }

      // 3. Heavy crisp outer contour stroke
      ctx.strokeStyle = outerStroke;
      ctx.lineWidth = outerStrokeW;
      drawTrackedText(line, tx, ty, 'stroke');

      // 4. Inner bright rim bevel highlight stroke
      ctx.strokeStyle = innerStroke;
      ctx.lineWidth = innerStrokeW;
      drawTrackedText(line, tx, ty - 0.6, 'stroke');

      // 5. Rich multi-stop metallic / enamel gradient face fill
      const grad = ctx.createLinearGradient(0, ty - fontSize * 0.52, 0, ty + fontSize * 0.52);
      for (const [stop, col] of gradStops) {
        grad.addColorStop(stop, col);
      }
      ctx.fillStyle = grad;
      drawTrackedText(line, tx, ty, 'fill');

      // 6. Upper specular gloss crescent band clipped inside glyph silhouette
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      const gloss = ctx.createLinearGradient(0, ty - fontSize * 0.55, 0, ty + fontSize * 0.02);
      gloss.addColorStop(0.0, 'rgba(255,255,255,0.44)');
      gloss.addColorStop(0.55, 'rgba(255,255,255,0.12)');
      gloss.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = gloss;
      ctx.fillRect(0, ty - fontSize * 0.6, widthPx, fontSize * 0.58);
      ctx.restore();
    }
  });

  return { canvas, widthPx, heightPx, padPx };
}

/**
 * Post-ToneMap Cinema Typography Overlay Layer.
 * Renders crisp sculpted titles & S3 optical bokeh blocks AFTER ToneMapping & Bloom
 * with aspect-safe virtual 1920x1080 coordinates.
 */
export class S3OverlayLayer {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(0, 1920, 0, 1080, -10, 10);
  private readonly quadGeo = new THREE.PlaneGeometry(1, 1);
  private readonly cache = new Map<string, CachedBlockTex>();
  private readonly meshPool: THREE.Mesh[] = [];
  private activeCount = 0;
  private frameCounter = 0;
  private supersample = 2.0;
  private activeBounds: Array<{ id: string; x: number; y: number; w: number; h: number }> = [];

  setSupersample(s: number): void {
    this.supersample = clamp(s, 1.25, 3.0);
  }

  private getOrCreateTex(spec: SculptedBlockSpec): CachedBlockTex {
    const key = [
      spec.text,
      Math.round(spec.size),
      spec.font ?? 'F4',
      spec.weight ?? 0,
      spec.color ?? '#FFF',
      spec.align ?? 'center',
      spec.sculpt ?? 'flat',
      spec.emblem ?? 'none',
      spec.emblemSide ?? 'left',
      spec.emblemColor ?? '',
      spec.badgeFill ?? '',
      spec.badgeBorder ?? '',
    ].join('|');

    const hit = this.cache.get(key);
    if (hit) {
      hit.lastUsedFrame = this.frameCounter;
      return hit;
    }

    const { canvas, widthPx, heightPx, padPx } = renderSculptedBlockCanvas(
      spec,
      this.supersample,
    );
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;

    const entry: CachedBlockTex = {
      key,
      texture,
      widthPx,
      heightPx,
      padPx,
      lastUsedFrame: this.frameCounter,
    };
    this.cache.set(key, entry);

    // LRU cap to keep GPU texture memory strictly bounded across 24 scenes
    if (this.cache.size > 96) {
      let oldestKey = '';
      let oldestFrame = Infinity;
      for (const [k, v] of this.cache) {
        if (v.lastUsedFrame < oldestFrame) {
          oldestFrame = v.lastUsedFrame;
          oldestKey = k;
        }
      }
      if (oldestKey) {
        this.cache.get(oldestKey)?.texture.dispose();
        this.cache.delete(oldestKey);
      }
    }
    return entry;
  }

  private acquireMesh(index: number): THREE.Mesh {
    if (index < this.meshPool.length) {
      const m = this.meshPool[index];
      m.visible = true;
      return m;
    }
    const mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: S3_CARD_VERT,
      fragmentShader: S3_CARD_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uProj: { value: this.camera.projectionMatrix },
        uRect: { value: new THREE.Vector4(960, 540, 200, 80) },
        uTransform: { value: new THREE.Vector4(1, 1, 0, 0) },
        tMap: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 512, 1 / 128) },
        uAlpha: { value: 1 },
        uBlurPx: { value: 0 },
        uTime: { value: 0 },
        uBoil: { value: 0 },
        uChromaPx: { value: 0 },
        uSweep: { value: 0.5 },
        uMetallic: { value: 0 },
      },
    });
    const mesh = new THREE.Mesh(this.quadGeo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 100 + index;
    this.scene.add(mesh);
    this.meshPool.push(mesh);
    return mesh;
  }

  /** Begin frame composition for active scene overlays */
  beginFrame(viewportWidth: number, viewportHeight: number): void {
    this.frameCounter++;
    this.activeCount = 0;
    this.activeBounds.length = 0;

    // Aspect-safe virtual 1920x1080 projection (fits inside viewport with zero distortion!)
    const targetAspect = 16 / 9;
    const viewAspect = Math.max(0.25, viewportWidth / Math.max(1, viewportHeight));
    if (viewAspect >= targetAspect) {
      const virtualW = 1080 * viewAspect;
      const padX = (virtualW - 1920) * 0.5;
      this.camera.left = -padX;
      this.camera.right = 1920 + padX;
      this.camera.top = 0;
      this.camera.bottom = 1080;
    } else {
      const virtualH = 1920 / viewAspect;
      const padY = (virtualH - 1080) * 0.5;
      this.camera.left = 0;
      this.camera.right = 1920;
      this.camera.top = -padY;
      this.camera.bottom = 1080 + padY;
    }
    this.camera.updateProjectionMatrix();
  }

  /** Submit a sculpted typography block for this frame */
  drawBlock(spec: SculptedBlockSpec, t: number): void {
    if (spec.visible === false) return;
    const alpha = spec.alpha ?? 1;
    if (alpha <= 0.005) return;

    const texEntry = this.getOrCreateTex(spec);
    const mesh = this.acquireMesh(this.activeCount++);
    const mat = mesh.material as THREE.RawShaderMaterial;

    let dx = 0;
    let dy = 0;
    let rot = spec.rotationRad ?? 0;
    let sx = spec.scaleX ?? 1;
    let sy = spec.scaleY ?? 1;
    let boil = 0;
    let chromaPx = 0;

    const intensity = spec.motionIntensity ?? 1;
    const mode = spec.motion ?? 'none';
    const seedIdx = this.activeCount * 17 + spec.id.length * 7;

    if (mode === 'boil') {
      const b = evalHandDrawnBoil(seedIdx, t, intensity);
      dx += b.dx;
      dy += b.dy;
      rot += b.rot;
      sx *= b.scale;
      sy *= b.scale;
      boil = intensity;
    } else if (mode === 'tremor') {
      const tr = evalCrisisTremor(seedIdx, this.activeCount, t, intensity);
      dx += tr.dx;
      dy += tr.dy;
      chromaPx = tr.chromaPx;
    } else if (mode === 'posterize') {
      const pj = evalPosterizeJitter(this.activeCount, t, t);
      rot += pj.angleRad * intensity;
      dy += pj.shiftY * intensity;
      sx *= pj.scale;
      sy *= pj.scale;
    }

    const halfW = texEntry.widthPx * 0.5;
    const halfH = texEntry.heightPx * 0.5;
    let cx = spec.x + dx;
    if (spec.align === 'left') cx = spec.x + halfW - texEntry.padPx + dx;
    else if (spec.align === 'right') cx = spec.x - halfW + texEntry.padPx + dx;
    const cy = spec.y + dy;

    const u = mat.uniforms;
    u.uProj.value = this.camera.projectionMatrix;
    (u.uRect.value as THREE.Vector4).set(cx, cy, halfW, halfH);
    (u.uTransform.value as THREE.Vector4).set(sx, sy, rot, 0);
    u.tMap.value = texEntry.texture;
    (u.uTexel.value as THREE.Vector2).set(1 / texEntry.widthPx, 1 / texEntry.heightPx);
    u.uAlpha.value = alpha;
    u.uBlurPx.value = Math.max(0, spec.blur ?? 0);
    u.uTime.value = t;
    u.uBoil.value = boil;
    u.uChromaPx.value = chromaPx;
    u.uSweep.value = spec.sweep ?? ((t * 0.42 + hash1i(seedIdx) * 0.2) % 1.4);
    u.uMetallic.value =
      spec.sculpt === 'bevel_gold' ||
      spec.sculpt === 'bevel_crimson' ||
      spec.sculpt === 'bevel_cyan'
        ? 1
        : 0;

    this.activeBounds.push({
      id: spec.id,
      x: cx - halfW * sx,
      y: cy - halfH * sy,
      w: texEntry.widthPx * sx,
      h: texEntry.heightPx * sy,
    });
  }

  /** Render all submitted blocks onto the current render target (screen) without clearing color */
  render(renderer: THREE.WebGLRenderer): void {
    for (let i = this.activeCount; i < this.meshPool.length; i++) {
      this.meshPool[i].visible = false;
    }
    if (this.activeCount === 0) return;
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = prevAutoClear;
  }

  getActiveBounds(): Array<{ id: string; x: number; y: number; w: number; h: number }> {
    return this.activeBounds;
  }

  dispose(): void {
    for (const v of this.cache.values()) {
      v.texture.dispose();
    }
    this.cache.clear();
    for (const m of this.meshPool) {
      (m.material as THREE.Material).dispose();
    }
    this.meshPool.length = 0;
    this.quadGeo.dispose();
  }
}

/**
 * Helper to create a true 3D spatial plaque (.in3D()) with sculpted typography baked at high DPI
 * for S01 desk paper ink, S02 cloud monuments, S05 gilded arch lintels, and S17 holographic gate clauses!
 */
export function createSpatialSculptedPlaque(
  spec: Omit<SculptedBlockSpec, 'id' | 'x' | 'y'>,
  worldHeight: number,
  options?: {
    additive?: boolean;
    doubleSide?: boolean;
    extrudeBoxDepth?: number;
    boxColor?: string;
    boxMetalness?: number;
    boxRoughness?: number;
  },
): {
  group: THREE.Group;
  texture: THREE.CanvasTexture;
  material: THREE.MeshBasicMaterial;
  dispose: () => void;
} {
  const { canvas, widthPx, heightPx } = renderSculptedBlockCanvas(
    { ...spec, id: 'spatial', x: 0, y: 0 },
    2.2,
  );
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  const aspect = widthPx / Math.max(1, heightPx);
  const worldWidth = worldHeight * aspect;
  const group = new THREE.Group();

  const geo = new THREE.PlaneGeometry(worldWidth, worldHeight);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    side: options?.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    blending: options?.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const face = new THREE.Mesh(geo, material);
  face.position.z = options?.extrudeBoxDepth ? options.extrudeBoxDepth * 0.5 + 0.01 : 0;
  group.add(face);

  let backingGeo: THREE.BufferGeometry | null = null;
  let backingMat: THREE.MeshStandardMaterial | null = null;
  if (options?.extrudeBoxDepth) {
    const bw = worldWidth * 0.92;
    const bh = worldHeight * 0.72;
    const br = Math.min(bw, bh) * 0.12;
    const bShape = new THREE.Shape();
    bShape.moveTo(-bw * 0.5 + br, -bh * 0.5);
    bShape.lineTo(bw * 0.5 - br, -bh * 0.5);
    bShape.quadraticCurveTo(bw * 0.5, -bh * 0.5, bw * 0.5, -bh * 0.5 + br);
    bShape.lineTo(bw * 0.5, bh * 0.5 - br);
    bShape.quadraticCurveTo(bw * 0.5, bh * 0.5, bw * 0.5 - br, bh * 0.5);
    bShape.lineTo(-bw * 0.5 + br, bh * 0.5);
    bShape.quadraticCurveTo(-bw * 0.5, bh * 0.5, -bw * 0.5, bh * 0.5 - br);
    bShape.lineTo(-bw * 0.5, -bh * 0.5 + br);
    bShape.quadraticCurveTo(-bw * 0.5, -bh * 0.5, -bw * 0.5 + br, -bh * 0.5);
    backingGeo = new THREE.ExtrudeGeometry(bShape, {
      depth: options.extrudeBoxDepth,
      bevelEnabled: true,
      bevelThickness: Math.min(0.015, options.extrudeBoxDepth * 0.25),
      bevelSize: Math.min(0.015, bh * 0.06),
      bevelSegments: 2,
    });
    backingGeo.translate(0, 0, -options.extrudeBoxDepth * 0.5);
    backingMat = new THREE.MeshStandardMaterial({
      color: options.boxColor ?? '#1a140d',
      metalness: options.boxMetalness ?? 0.85,
      roughness: options.boxRoughness ?? 0.25,
    });
    const backing = new THREE.Mesh(backingGeo, backingMat);
    backing.castShadow = true;
    backing.receiveShadow = true;
    group.add(backing);
  }

  return {
    group,
    texture,
    material,
    dispose: () => {
      geo.dispose();
      material.dispose();
      texture.dispose();
      backingGeo?.dispose();
      backingMat?.dispose();
    },
  };
}
