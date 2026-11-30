import * as THREE from 'three';
import { GfxKernel } from './gfx';
import { PitchFreeFoleyEngine } from './sfx';
import {
  DEFAULT_BPM,
  getSceneById,
  resolveTimeline,
  SupportedBpm,
  TIMELINE,
  TOTAL_DURATION_SEC,
  TransitionType,
} from './timeline';
import { ensureCinemaFontsReady, S3OverlayLayer } from './type';
import { TransitionController } from '../transitions';
import type { CinemaScene } from '../scenes/sceneContext';
import { createSceneById } from '../scenes/registry';

export interface DirectorState {
  playing: boolean;
  globalSec: number;
  sceneId: string;
  sceneTitle: string;
  sceneSubtitle: string;
  act: 1 | 2 | 3 | 4;
  localSec: number;
  bpm: SupportedBpm;
  muted: boolean;
  isSoftwareGl: boolean;
  transitionType: TransitionType;
  transitionProgress: number;
}

export interface WindowDirectorApi {
  seek: (globalSec: number) => void;
  seekScene: (id: string, localSec?: number) => void;
  play: () => void;
  pause: () => void;
  previewTransition: (name: TransitionType, progress: number) => void;
  getMemoryStats: () => { calls: number; triangles: number; geometries: number; textures: number };
  getTextBounds: () => Array<{ id: string; x: number; y: number; w: number; h: number }>;
  getState: () => DirectorState;
}

declare global {
  interface Window {
    __director?: WindowDirectorApi;
  }
}

export class CinemaFilmEngine {
  private readonly gfx: GfxKernel;
  private readonly overlay: S3OverlayLayer;
  private readonly sfx: PitchFreeFoleyEngine;
  private readonly transitions: TransitionController;
  private readonly onState: (s: DirectorState) => void;
  private readonly activeScenes = new Map<string, CinemaScene>();
  private readonly resizeObserver: ResizeObserver;

  private playing = false;
  private globalSec = 0;
  private bpm: SupportedBpm = DEFAULT_BPM;
  private lastTickMs = 0;
  private lastHudEmitMs = 0;
  private rafId = 0;
  private timerId = 0;
  private disposed = false;
  private previewTrans: { name: TransitionType; progress: number } | null = null;
  private currentState: DirectorState;

  constructor(
    container: HTMLElement,
    onState: (s: DirectorState) => void,
    pxOverride?: number,
  ) {
    this.onState = onState;
    this.gfx = new GfxKernel(container, pxOverride);
    this.overlay = new S3OverlayLayer();
    this.overlay.setSupersample(this.gfx.isSoftwareGl ? 1.5 : 2.2);
    this.sfx = new PitchFreeFoleyEngine();
    this.transitions = new TransitionController(this.gfx.isSoftwareGl);

    this.currentState = this.computeState(0);

    this.resizeObserver = new ResizeObserver((entries) => {
      if (this.disposed) return;
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 32 && rect.height > 32) {
        this.gfx.resize(rect.width, rect.height);
        this.renderCurrentFrame(0.016);
      }
    });
    this.resizeObserver.observe(container);

    // Expose deterministic director verification API
    if (typeof window !== 'undefined') {
      window.__director = {
        seek: (sec) => this.seek(sec),
        seekScene: (id, local = 0.05) => this.seekScene(id, local),
        play: () => this.play(),
        pause: () => this.pause(),
        previewTransition: (name, progress) => this.previewTransition(name, progress),
        getMemoryStats: () => this.gfx.getMemoryStats(),
        getTextBounds: () => this.overlay.getActiveBounds(),
        getState: () => this.getState(),
      };
    }

    // Load bundled WOFF2 fonts cleanly before initial paint
    void ensureCinemaFontsReady().then(() => {
      if (!this.disposed) {
        this.renderCurrentFrame(0.016);
        this.emitState(true);
      }
    });
  }

  private computeState(sec: number): DirectorState {
    const f = resolveTimeline(sec);
    return {
      playing: this.playing,
      globalSec: f.globalSec,
      sceneId: f.sceneA.id,
      sceneTitle: f.sceneA.title,
      sceneSubtitle: f.sceneA.subtitle,
      act: f.sceneA.act,
      localSec: f.localSecA,
      bpm: this.bpm,
      muted: this.sfx.isMuted(),
      isSoftwareGl: this.gfx.isSoftwareGl,
      transitionType: this.previewTrans?.name ?? f.transitionType,
      transitionProgress: this.previewTrans?.progress ?? f.transitionProgress,
    };
  }

  private emitState(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmitMs < 110) return; // <= 10Hz React HUD throttle
    this.lastHudEmitMs = now;
    this.currentState = this.computeState(this.globalSec);
    this.onState(this.currentState);
  }

  private acquireScene(id: string): CinemaScene {
    let sc = this.activeScenes.get(id);
    if (!sc) {
      sc = createSceneById(id, this.gfx);
      this.activeScenes.set(id, sc);
    }
    return sc;
  }

  /** Strict VRAM lifecycle: dispose scenes outside the active window */
  private keepOnly(ids: Set<string>): void {
    for (const [id, sc] of this.activeScenes) {
      if (!ids.has(id)) {
        sc.dispose();
        this.activeScenes.delete(id);
      }
    }
  }

  getState(): DirectorState {
    return this.currentState;
  }

  setBpm(bpm: SupportedBpm): void {
    this.bpm = bpm;
    this.emitState(true);
  }

  toggleMute(): void {
    this.sfx.setMuted(!this.sfx.isMuted());
    this.emitState(true);
  }

  play(): void {
    this.previewTrans = null;
    this.sfx.unlock();
    if (this.globalSec >= TOTAL_DURATION_SEC - 0.05) {
      this.globalSec = 0;
      this.sfx.resetTriggers();
    }
    if (this.playing) return;
    this.playing = true;
    this.lastTickMs = performance.now();
    this.emitState(true);
    this.scheduleNextTick();
  }

  pause(): void {
    this.playing = false;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timerId);
    this.emitState(true);
  }

  togglePlay(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(globalSec: number): void {
    this.previewTrans = null;
    this.globalSec = Math.max(0, Math.min(TOTAL_DURATION_SEC - 0.001, globalSec));
    this.sfx.resetTriggers();
    this.renderCurrentFrame(0.016);
    this.emitState(true);
  }

  seekScene(id: string, localSec = 0.05): void {
    const profile = getSceneById(id);
    if (!profile) return;
    const clampedLocal = Math.max(0, Math.min(profile.durationSec - 0.01, localSec));
    this.seek(profile.startSec + clampedLocal);
  }

  previewTransition(name: TransitionType, progress: number): void {
    this.pause();
    this.previewTrans = { name, progress: Math.max(0, Math.min(1, progress)) };
    this.renderCurrentFrame(0.016);
    this.emitState(true);
  }

  /** Software-WebGL fence pacing per threejs skill so CPU SwiftShader never starves Chromium */
  private afterDraw(cb: () => void): void {
    const gl = this.gfx.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || !this.playing) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.timerId = window.setTimeout(poll, 8);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timerId = window.setTimeout(cb, 75);
      }
    };
    this.timerId = window.setTimeout(poll, 8);
  }

  private scheduleNextTick(): void {
    if (this.disposed || !this.playing) return;
    const tick = () => {
      if (this.disposed || !this.playing) return;
      const now = performance.now();
      const rawDt = (now - this.lastTickMs) / 1000;
      this.lastTickMs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.1);
      const speedMul = this.bpm / DEFAULT_BPM;
      this.globalSec += dt * speedMul;

      if (this.globalSec >= TOTAL_DURATION_SEC) {
        this.globalSec = TOTAL_DURATION_SEC - 0.001;
        this.renderCurrentFrame(dt);
        this.pause();
        return;
      }

      this.renderCurrentFrame(dt);
      this.emitState(false);

      if (this.gfx.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };

    if (this.gfx.isSoftwareGl) {
      this.rafId = requestAnimationFrame(tick);
    } else {
      this.rafId = requestAnimationFrame(tick);
    }
  }

  private renderCurrentFrame(dt: number): void {
    const frame = resolveTimeline(this.globalSec);
    const useTransition =
      (frame.inTransition && frame.sceneB !== null) || this.previewTrans !== null;

    const sceneBProfile =
      frame.sceneB ??
      TIMELINE[(frame.sceneA.index + 1) % TIMELINE.length];

    const keep = new Set<string>([frame.sceneA.id]);
    if (useTransition) keep.add(sceneBProfile.id);
    this.keepOnly(keep);

    const sceneA = this.acquireScene(frame.sceneA.id);
    const paramsA = {
      t: frame.localSecA,
      dt,
      globalSec: this.globalSec,
      bpm: this.bpm,
      width: this.gfx.width,
      height: this.gfx.height,
      profile: frame.sceneA,
      overlay: this.overlay,
      sfx: this.sfx,
      gfx: this.gfx,
    };

    if (!useTransition) {
      this.gfx.parkSecondary();
      // 1. Render Scene A into HDR rtA
      this.gfx.renderer.setRenderTarget(this.gfx.rtA);
      this.gfx.renderer.clear();
      sceneA.render(paramsA);

      // 2. Resolve HDR -> Screen with Scene A's isolated AgX / ACES / None + DoF + Bloom + Matte
      const camRange = sceneA.getCameraRange?.() ?? { near: 0.1, far: 120 };
      const matte = sceneA.getMatteOverride?.(frame.localSecA, this.gfx.width, this.gfx.height);
      this.gfx.resolveToTarget(
        this.gfx.rtA,
        null,
        frame.sceneA,
        camRange.near,
        camRange.far,
        matte,
      );

      // 3. Render Post-ToneMap Sculpted Typography directly onto screen (crisp, never bloomed/grayed!)
      this.overlay.beginFrame(this.gfx.width, this.gfx.height);
      sceneA.renderOverlay(paramsA);
      this.overlay.render(this.gfx.renderer);
      return;
    }

    // Cross-medium transition: resolve Scene A and Scene B into their OWN LDR FBOs first!
    this.gfx.ensureSecondarySize();
    const sceneB = this.acquireScene(sceneBProfile.id);
    const paramsB = {
      ...paramsA,
      t: frame.inTransition ? frame.localSecB : 1.5,
      profile: sceneBProfile,
    };

    // Render & resolve Scene A + Overlay A -> rtLdrA
    this.gfx.renderer.setRenderTarget(this.gfx.rtA);
    this.gfx.renderer.clear();
    sceneA.render(paramsA);
    const rangeA = sceneA.getCameraRange?.() ?? { near: 0.1, far: 120 };
    const matteA = sceneA.getMatteOverride?.(frame.localSecA, this.gfx.width, this.gfx.height);
    this.gfx.resolveToTarget(this.gfx.rtA, this.gfx.rtLdrA, frame.sceneA, rangeA.near, rangeA.far, matteA);
    this.gfx.renderer.setRenderTarget(this.gfx.rtLdrA);
    this.overlay.beginFrame(this.gfx.width, this.gfx.height);
    sceneA.renderOverlay(paramsA);
    this.overlay.render(this.gfx.renderer);

    // Render & resolve Scene B + Overlay B -> rtLdrB
    this.gfx.renderer.setRenderTarget(this.gfx.rtB);
    this.gfx.renderer.clear();
    sceneB.render(paramsB);
    const rangeB = sceneB.getCameraRange?.() ?? { near: 0.1, far: 120 };
    const matteB = sceneB.getMatteOverride?.(paramsB.t, this.gfx.width, this.gfx.height);
    this.gfx.resolveToTarget(this.gfx.rtB, this.gfx.rtLdrB, sceneBProfile, rangeB.near, rangeB.far, matteB);
    this.gfx.renderer.setRenderTarget(this.gfx.rtLdrB);
    this.overlay.beginFrame(this.gfx.width, this.gfx.height);
    sceneB.renderOverlay(paramsB);
    this.overlay.render(this.gfx.renderer);

    // Run physical GPU transition directly to screen
    const transType = this.previewTrans?.name ?? frame.transitionType;
    const transProg = this.previewTrans?.progress ?? frame.transitionProgress;
    const portalQuad =
      transType === 'portal'
        ? sceneA.getPortalQuad?.(frame.localSecA, this.gfx.width, this.gfx.height)
        : undefined;
    this.transitions.render(
      this.gfx.renderer,
      this.gfx.rtLdrA.texture,
      this.gfx.rtLdrB.texture,
      transType,
      transProg,
      this.gfx.width,
      this.gfx.height,
      portalQuad,
    );
  }

  dispose(): void {
    this.disposed = true;
    this.pause();
    this.resizeObserver.disconnect();
    for (const sc of this.activeScenes.values()) {
      sc.dispose();
    }
    this.activeScenes.clear();
    this.transitions.dispose();
    this.overlay.dispose();
    this.sfx.dispose();
    this.gfx.dispose();
    if (typeof window !== 'undefined' && window.__director) {
      delete window.__director;
    }
  }
}
