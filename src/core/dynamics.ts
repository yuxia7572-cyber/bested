/**
 * t3ssel8r Pole-Zero Matched Second-Order Dynamics, Deterministic Hash1i Micro-Motion,
 * and Chunk-to-Slot-to-Bridge Choreography Math.
 */

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

export function easeOutExpo(t: number): number {
  const c = clamp(t, 0, 1);
  return c === 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

export function easeInOutQuint(t: number): number {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 16 * c * c * c * c * c : 1 - Math.pow(-2 * c + 2, 5) / 2;
}

/** Deterministic non-periodic integer hash returning [-1, 1] (never periodic Math.sin!) */
export function hash1i(n: number): number {
  let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (((x ^ (x >>> 16)) >>> 0) / 4294967295) * 2 - 1;
}

export function hash01(n: number): number {
  return hash1i(n) * 0.5 + 0.5;
}

export type DynamicsPreset = 'steadicam' | 'precision' | 'organic' | 'monolith' | 'snappy' | 'heavy';

export const DYNAMICS_PRESETS: Record<DynamicsPreset, { f: number; z: number; r: number }> = {
  steadicam: { f: 1.1, z: 1.0, r: 0.0 },
  precision: { f: 3.2, z: 0.6, r: 1.2 },
  organic: { f: 2.0, z: 0.45, r: -1.5 },
  monolith: { f: 1.6, z: 0.88, r: 0.2 },
  snappy: { f: 3.8, z: 0.68, r: 1.0 },
  heavy: { f: 1.85, z: 0.78, r: -0.35 },
};

/**
 * Exact pole-zero matched 2nd-order spring system supporting anticipation (r < 0)
 * and crisp high-damping lock-in. Stable for any dt.
 */
export class SecondOrderDynamics {
  private readonly _w: number;
  private readonly _z: number;
  private readonly _d: number;
  private readonly k1: number;
  private readonly k2: number;
  private readonly k3: number;
  private xp: number;
  public y: number;
  private yd = 0;

  constructor(f: number, z: number, r: number, x0 = 0) {
    this._w = 2 * Math.PI * f;
    this._z = z;
    this._d = this._w * Math.sqrt(Math.abs(z * z - 1));
    this.k1 = z / (Math.PI * f);
    this.k2 = 1 / (this._w * this._w);
    this.k3 = (r * z) / this._w;
    this.xp = this.y = x0;
  }

  static fromPreset(preset: DynamicsPreset, x0 = 0): SecondOrderDynamics {
    const p = DYNAMICS_PRESETS[preset];
    return new SecondOrderDynamics(p.f, p.z, p.r, x0);
  }

  reset(x0: number): void {
    this.xp = x0;
    this.y = x0;
    this.yd = 0;
  }

  update(dt: number, x: number): number {
    const T = clamp(dt, 1e-4, 0.05);
    const xd = (x - this.xp) / T;
    this.xp = x;

    let k1s = this.k1;
    let k2s = this.k2;
    if (this._w * T < this._z) {
      k2s = Math.max(this.k2, (T * T) / 2 + (T * this.k1) / 2, T * this.k1);
    } else {
      const t1 = Math.exp(-this._z * this._w * T);
      const alpha =
        2 * t1 * (this._z <= 1 ? Math.cos(T * this._d) : Math.cosh(T * this._d));
      const t2 = T / (1 + t1 * t1 - alpha);
      k1s = (1 - t1 * t1) * t2;
      k2s = T * t2;
    }

    this.y += T * this.yd;
    this.yd += (T * (x + this.k3 * xd - this.y - k1s * this.yd)) / k2s;
    return this.y;
  }
}

/**
 * Deterministic stateless evaluation of a second-order spring step response (0 -> 1)
 * for exact scrubbing via window.__director.seek(t) with zero accumulated drift!
 */
export function evalSpringStep(
  localAge: number,
  preset: DynamicsPreset = 'precision',
): number {
  if (localAge <= 0) return 0;
  if (localAge >= 2.2) return 1;
  const p = DYNAMICS_PRESETS[preset];
  const w = 2 * Math.PI * p.f;
  const z = p.z;
  const r = p.r;
  const t = localAge;

  // Impulse-step closed form approximation with anticipation dip when r < 0
  if (z < 1) {
    const wd = w * Math.sqrt(1 - z * z);
    const env = Math.exp(-z * w * t);
    const phase = Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t);
    const base = 1 - env * phase;
    // Anticipation kick for organic (r < 0) or crisp overshoot for precision (r > 0)
    const kick = r * 0.14 * env * Math.sin(wd * t * 1.15);
    return base + kick;
  }
  const env = Math.exp(-w * t);
  return 1 - env * (1 + w * t);
}

/**
 * Chunk-to-Slot-to-Bridge Choreography Evaluator (Harness Keyword 05).
 * Step 1 (0.00 - 0.35s): Pop at focus point with area-conserving squash/stretch.
 * Step 2 (0.35 - 0.85s): Fly via 2nd-order spring into target slot with impact recoil.
 * Step 3 (0.85 - 1.25s): Weld bridge arrow (0 -> 1) locking causality.
 */
export interface ChunkPose {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
  blur: number;
  bridgeProgress: number;
  landed: boolean;
}

export function evaluateChunkToSlot(
  t: number,
  appearAt: number,
  focusX: number,
  focusY: number,
  slotX: number,
  slotY: number,
  preset: DynamicsPreset = 'precision',
): ChunkPose {
  const age = t - appearAt;
  if (age < 0) {
    return {
      x: focusX,
      y: focusY,
      scaleX: 0.72,
      scaleY: 0.72,
      alpha: 0,
      blur: 14,
      bridgeProgress: 0,
      landed: false,
    };
  }

  // Phase 1: Focus pop (0 -> 0.34s)
  const pop = evalSpringStep(age * 1.4, 'precision');
  const alpha = smoothstep(0, 0.16, age);
  const blur = (1 - smoothstep(0, 0.24, age)) * 12;

  // Phase 2: Flight into slot (0.34s -> 0.92s)
  const flyAge = Math.max(0, age - 0.34);
  const fly = evalSpringStep(flyAge * 1.15, preset);

  const x = lerp(focusX, slotX, fly);
  const y = lerp(focusY, slotY, fly);

  // Area-conserving squash & stretch during pop & landing impact
  const impactAge = Math.max(0, age - 0.68);
  const impactWave =
    impactAge > 0 && impactAge < 0.4
      ? Math.exp(-impactAge * 12) * Math.sin(impactAge * 28) * 0.085
      : 0;
  const popStretch =
    age < 0.34 ? Math.exp(-age * 10) * Math.sin(age * 24) * 0.09 : 0;

  const baseScale = lerp(0.86, 1.0, clamp(pop, 0, 1.15)) * lerp(1.08, 1.0, clamp(fly, 0, 1));
  const squash = 1 + popStretch + impactWave;
  const scaleX = baseScale * squash;
  const scaleY = baseScale / squash; // Area conserved: scaleX * scaleY === baseScale^2

  // Phase 3: Bridge weld (0.72s -> 1.12s)
  const bridgeProgress = easeOutExpo(clamp((age - 0.72) / 0.4, 0, 1));

  return {
    x,
    y,
    scaleX,
    scaleY,
    alpha,
    blur,
    bridgeProgress,
    landed: age >= 0.68,
  };
}

/** 9fps Hand-Drawn Boil micro-motion (Harness Keyword 02) */
export function evalHandDrawnBoil(
  glyphIndex: number,
  t: number,
  intensity = 1.0,
): { dx: number; dy: number; rot: number; scale: number } {
  const step = Math.floor(t * 9.0);
  const seed = step * 131 + glyphIndex * 17;
  return {
    dx: hash1i(seed + 1) * 1.15 * intensity,
    dy: hash1i(seed + 2) * 1.15 * intensity,
    rot: hash1i(seed + 3) * 0.011 * intensity,
    scale: 1.0 + hash1i(seed + 4) * 0.012 * intensity,
  };
}

/** 24Hz Crisis High-Frequency Micro-Tremor (Harness Keyword 03) */
export function evalCrisisTremor(
  glyphIndex: number,
  lineIndex: number,
  t: number,
  stress = 1.0,
): { dx: number; dy: number; chromaPx: number } {
  const tick = Math.floor(t * 24.0);
  const s = tick * 97 + glyphIndex * 31;
  let dx = hash1i(s) * 1.6 * stress;
  const dy = hash1i(s + 5) * 1.2 * stress;
  let chromaPx = 1.2 * stress;
  if (hash1i(tick * 19 + lineIndex * 7) > 0.84) {
    dx += hash1i(s + 11) * 4.5 * stress;
    chromaPx = 2.4 * stress;
  }
  return { dx, dy, chromaPx };
}

/** 210ms Stepped Posterize Jitter + Monotonic Irreversible Dolly (Harness Keyword 04) */
export function evalPosterizeJitter(
  chunkIndex: number,
  t: number,
  localAge: number,
): { angleRad: number; shiftY: number; scale: number } {
  const step = Math.floor(t / 0.21);
  const angleRad = hash1i(step * 43 + chunkIndex * 13) * ((1.45 * Math.PI) / 180);
  const shiftY = hash1i(step * 29 + chunkIndex * 7) * 2.2;
  const scale = 1.0 + clamp(localAge / 8.0, 0, 1) * 0.06;
  return { angleRad, shiftY, scale };
}
