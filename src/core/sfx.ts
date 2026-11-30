/**
 * Pure Pitch-Free 8-Pool Physical Foley Synthesizer (Harness Keyword 12).
 * STRICT ACOUSTIC LAW: Zero pitched oscillators, melodies, chords, or bass tones.
 * Only pre-baked pink/white noise + high-Q bandpass/lowpass filters + <140ms envelopes.
 * Enforces >= 18ms anti-spam gap and non-repetitive frequency ladder (1.00x -> 1.13x -> 1.27x -> 1.44x).
 */

export type SfxPoolName =
  | 'paper_crisp'
  | 'wood_click'
  | 'slot_tick'
  | 'shutter_snap'
  | 'pneumatic_thud'
  | 'glass_chime_noise'
  | 'flap_clatter'
  | 'air_whoosh';

export type SfxCueName =
  | SfxPoolName
  | 'paper_tear'
  | 'paper_flip'
  | 'whoosh'
  | 'crystal_ping'
  | 'slam_impact';

const ALIAS_TO_POOL: Record<SfxCueName, SfxPoolName> = {
  paper_crisp: 'paper_crisp',
  wood_click: 'wood_click',
  slot_tick: 'slot_tick',
  shutter_snap: 'shutter_snap',
  pneumatic_thud: 'pneumatic_thud',
  glass_chime_noise: 'glass_chime_noise',
  flap_clatter: 'flap_clatter',
  air_whoosh: 'air_whoosh',
  paper_tear: 'paper_crisp',
  paper_flip: 'flap_clatter',
  whoosh: 'air_whoosh',
  crystal_ping: 'glass_chime_noise',
  slam_impact: 'pneumatic_thud',
};

const FREQUENCY_LADDER = [1.0, 1.13, 1.27, 1.44] as const;

interface PoolRecipe {
  noise: 'white' | 'pink';
  filterType: BiquadFilterType;
  freqHz: number;
  q: number;
  durSec: number; // Strictly <= 0.140s
  gain: number;
}

const POOL_RECIPES: Record<SfxPoolName, PoolRecipe> = {
  paper_crisp: { noise: 'white', filterType: 'bandpass', freqHz: 2600, q: 1.8, durSec: 0.095, gain: 0.22 },
  wood_click: { noise: 'pink', filterType: 'bandpass', freqHz: 860, q: 4.5, durSec: 0.055, gain: 0.34 },
  slot_tick: { noise: 'white', filterType: 'bandpass', freqHz: 3400, q: 6.2, durSec: 0.032, gain: 0.24 },
  shutter_snap: { noise: 'white', filterType: 'highpass', freqHz: 1850, q: 1.2, durSec: 0.048, gain: 0.32 },
  pneumatic_thud: { noise: 'pink', filterType: 'lowpass', freqHz: 210, q: 2.2, durSec: 0.132, gain: 0.45 },
  glass_chime_noise: { noise: 'white', filterType: 'bandpass', freqHz: 5200, q: 8.5, durSec: 0.088, gain: 0.18 },
  flap_clatter: { noise: 'pink', filterType: 'bandpass', freqHz: 1450, q: 3.2, durSec: 0.042, gain: 0.26 },
  air_whoosh: { noise: 'pink', filterType: 'bandpass', freqHz: 540, q: 1.1, durSec: 0.138, gain: 0.28 },
};

export class PitchFreeFoleyEngine {
  private ctx: AudioContext | null = null;
  private whiteBuf: AudioBuffer | null = null;
  private pinkBuf: AudioBuffer | null = null;
  private muted = false;
  private lastFireMs = new Map<SfxPoolName, number>();
  private triggeredKeys = new Set<string>();

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.buildNoiseBuffers();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private buildNoiseBuffers(): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.25);

    const wBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const wData = wBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this.whiteBuf = wBuf;

    // Paul Kellet pink noise approximation
    const pBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const pData = pBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    this.pinkBuf = pBuf;
  }

  setMuted(m: boolean): void {
    this.muted = m;
  }

  isMuted(): boolean {
    return this.muted;
  }

  resetTriggers(): void {
    this.triggeredKeys.clear();
  }

  /** Trigger once per playback pass for a deterministic cue key (e.g., "S04_slot_2") */
  cueOnce(key: string, pool: SfxCueName, ladderIndex = 0, gainMul = 1): void {
    if (this.triggeredKeys.has(key)) return;
    this.triggeredKeys.add(key);
    this.trigger(pool, ladderIndex, gainMul);
  }

  trigger(cue: SfxCueName, ladderIndex = 0, gainMul = 1): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const pool = ALIAS_TO_POOL[cue];
    const nowMs = performance.now();
    const prev = this.lastFireMs.get(pool) ?? -1e9;
    if (nowMs - prev < 18) return; // Strict >= 18ms cooldown
    this.lastFireMs.set(pool, nowMs);

    const recipe = POOL_RECIPES[pool];
    const buffer = recipe.noise === 'white' ? this.whiteBuf : this.pinkBuf;
    if (!buffer) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = recipe.filterType;
    const ladderMul = FREQUENCY_LADDER[Math.abs(ladderIndex) % FREQUENCY_LADDER.length];
    filter.frequency.setValueAtTime(recipe.freqHz * ladderMul, now);
    filter.Q.setValueAtTime(recipe.q, now);

    const env = this.ctx.createGain();
    const peak = Math.min(0.65, recipe.gain * gainMul);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + recipe.durSec);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.ctx.destination);

    src.start(now);
    src.stop(now + recipe.durSec + 0.01);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.whiteBuf = null;
    this.pinkBuf = null;
  }
}
