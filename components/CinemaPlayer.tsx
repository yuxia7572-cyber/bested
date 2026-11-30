'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CinemaFilmEngine, type DirectorState } from '@/src/core/engine';
import {
  ACT_TITLES,
  DEFAULT_BPM,
  formatTimecode,
  SUPPORTED_BPMS,
  TIMELINE,
  TOTAL_DURATION_SEC,
  type SupportedBpm,
} from '@/src/core/timeline';
import { FACTS } from '@/src/data/facts';

const INITIAL_STATE: DirectorState = {
  playing: false,
  globalSec: 0,
  sceneId: 'S01',
  sceneTitle: TIMELINE[0].title,
  sceneSubtitle: TIMELINE[0].subtitle,
  act: 1,
  localSec: 0,
  bpm: DEFAULT_BPM,
  muted: false,
  isSoftwareGl: false,
  transitionType: 'none',
  transitionProgress: 0,
};

export default function CinemaPlayer() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CinemaFilmEngine | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [state, setState] = useState<DirectorState>(INITIAL_STATE);
  const [curtainOpen, setCurtainOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const currentSceneIndex = useMemo(
    () => Math.max(0, TIMELINE.findIndex((s) => s.id === state.sceneId)),
    [state.sceneId],
  );

  const scheduleHideControls = useCallback((isPlaying: boolean) => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (isPlaying) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2800);
    }
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (engineRef.current?.getState().playing) {
      scheduleHideControls(true);
    }
  }, [scheduleHideControls]);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const pxParam = params.get('px');
    const pxOverride = pxParam ? Number(pxParam) : undefined;

    const engine = new CinemaFilmEngine(
      container,
      (nextState) => {
        setState(nextState);
      },
      Number.isFinite(pxOverride) ? pxOverride : undefined,
    );
    engineRef.current = engine;

    const sceneParam = params.get('scene');
    const localParam = params.get('local');
    const tParam = params.get('t');
    const autoPlay = params.get('play') === '1' || params.get('autostart') === '1';

    if (sceneParam) {
      const localSec = localParam ? Number(localParam) : 3.2;
      engine.seekScene(sceneParam, Number.isFinite(localSec) ? localSec : 3.2);
      queueMicrotask(() => setCurtainOpen(true));
    } else if (tParam && Number.isFinite(Number(tParam))) {
      engine.seek(Number(tParam));
      queueMicrotask(() => setCurtainOpen(true));
    } else {
      // Render S01 sunlit desk at its golden hero pose behind the opening curtain
      engine.seekScene('S01', 2.4);
    }

    if (autoPlay) {
      queueMicrotask(() => setCurtainOpen(true));
      engine.play();
    }

    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartFilm = useCallback(() => {
    setCurtainOpen(true);
    const engine = engineRef.current;
    if (!engine) return;
    engine.seek(0);
    engine.play();
    scheduleHideControls(true);
  }, [scheduleHideControls]);

  const handleTogglePlay = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!curtainOpen) {
      handleStartFilm();
      return;
    }
    engine.togglePlay();
    const playingNow = engine.getState().playing;
    setControlsVisible(true);
    scheduleHideControls(playingNow);
  }, [curtainOpen, handleStartFilm, scheduleHideControls]);

  const handleStepScene = useCallback((delta: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    const idx = TIMELINE.findIndex((s) => s.id === engine.getState().sceneId);
    const nextIdx = (idx + delta + TIMELINE.length) % TIMELINE.length;
    const prevTransDur = nextIdx > 0 ? TIMELINE[nextIdx - 1].transitionDurationSec : 0;
    setCurtainOpen(true);
    engine.seekScene(TIMELINE[nextIdx].id, prevTransDur + 0.12);
    revealControls();
  }, [revealControls]);

  const handleJumpScene = useCallback((id: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    const idx = TIMELINE.findIndex((s) => s.id === id);
    const prevTransDur = idx > 0 ? TIMELINE[idx - 1].transitionDurationSec : 0;
    setCurtainOpen(true);
    setDrawerOpen(false);
    engine.seekScene(id, prevTransDur + 0.12);
    revealControls();
  }, [revealControls]);

  const handleScrub = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    setCurtainOpen(true);
    engine.seek(ratio * TOTAL_DURATION_SEC);
    revealControls();
  }, [revealControls]);

  const handleBpmCycle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const currIdx = SUPPORTED_BPMS.indexOf(engine.getState().bpm);
    const nextBpm: SupportedBpm = SUPPORTED_BPMS[(currIdx + 1) % SUPPORTED_BPMS.length];
    engine.setBpm(nextBpm);
    revealControls();
  }, [revealControls]);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleStepScene(1);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleStepScene(-1);
      } else if (e.key === 'm' || e.key === 'M') {
        engineRef.current?.toggleMute();
        revealControls();
      } else if (e.key === 'g' || e.key === 'G') {
        setDrawerOpen((v) => !v);
        setControlsVisible(true);
      } else if (e.key === 'f' || e.key === 'F') {
        handleToggleFullscreen();
      } else if (e.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleStepScene, handleToggleFullscreen, revealControls]);

  const progressPct = (state.globalSec / TOTAL_DURATION_SEC) * 100;

  const acts = useMemo(() => {
    return ([1, 2, 3, 4] as const).map((actNum) => ({
      actNum,
      title: ACT_TITLES[actNum],
      scenes: TIMELINE.filter((s) => s.act === actNum),
    }));
  }, []);

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-[#06080D] text-[#FAF9F5] select-none"
      onMouseMove={revealControls}
    >
      {/* 100% Full-Bleed WebGL2 Cinema Canvas Stage */}
      <div
        ref={stageRef}
        onClick={() => {
          if (curtainOpen && !drawerOpen) handleTogglePlay();
        }}
        className="absolute inset-0 h-full w-full cursor-pointer"
        aria-label="上海商帅 4 分钟电影级纯代码概念短片画布"
      />

      {/* Opening Archival Screening Curtain */}
      <AnimatePresence>
        {!curtainOpen && (
          <motion.section
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] } }}
            className="absolute inset-0 z-30 flex flex-col items-center justify-between bg-gradient-to-b from-[#06080D]/88 via-[#06080D]/68 to-[#06080D]/92 px-8 py-10"
          >
            {/* Top Editorial Colophon */}
            <div className="flex w-full max-w-6xl items-center justify-between border-b border-white/15 pb-4 text-xs tracking-[0.22em] text-[#E2DFD7]/80">
              <span style={{ fontFamily: 'var(--font-mono)' }}>
                SHANGHAI SHANGSHUAI · 1999—2026
              </span>
              <span style={{ fontFamily: 'var(--font-mono)' }}>
                240s · 24 SCENES · 120 BPM · REAL-TIME WEBGL2
              </span>
            </div>

            {/* Center Monumental Film Title & Single Primary Screening CTA */}
            <div className="flex max-w-4xl flex-col items-center text-center">
              <div
                className="mb-5 border border-[#D4AF37]/50 bg-[#0A0D14]/70 px-4 py-1.5 text-xs tracking-[0.26em] text-[#FDE047]"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {FACTS.brand.name} · 2026 年度品牌概念短片
              </div>

              <h1
                className="text-5xl leading-[1.12] tracking-wide text-[#FAF9F5] drop-shadow-[0_10px_32px_rgba(0,0,0,0.65)] sm:text-7xl"
                style={{ fontFamily: 'var(--font-monument)' }}
              >
                大健康企业家的时代叩问
              </h1>

              <p
                className="mt-5 max-w-2xl text-base leading-relaxed text-[#E2DFD7]/90 sm:text-lg"
                style={{ fontFamily: 'var(--font-editorial)' }}
              >
                {FACTS.brand.yearsDeep} 载沉淀 · {FACTS.scale.alumniCount} 医药健康校友星海 · 全球合规出海 × 企业级 AI 先进生产力
              </p>

              <div className="mt-10 flex items-center gap-4">
                <button
                  type="button"
                  onClick={handleStartFilm}
                  className="group flex items-center gap-3 border border-[#FDE047] bg-[#FDE047] px-8 py-4 text-base font-bold tracking-[0.18em] text-[#090B0F] shadow-[0_12px_36px_rgba(253,224,71,0.28)] transition-all hover:bg-[#FEF08A] active:scale-[0.98]"
                  style={{ fontFamily: 'var(--font-sans)' }}
                >
                  <Play className="h-5 w-5 fill-current transition-transform group-hover:translate-x-0.5" />
                  <span>开启放映 · PLAY 04:00</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCurtainOpen(true);
                    setDrawerOpen(true);
                  }}
                  className="flex items-center gap-2.5 border border-white/25 bg-[#0A0D14]/75 px-6 py-4 text-sm font-medium tracking-[0.14em] text-[#FAF9F5] transition-colors hover:border-[#FDE047]/70 hover:text-[#FDE047]"
                  style={{ fontFamily: 'var(--font-sans)' }}
                >
                  <Layers className="h-4 w-4" />
                  <span>24 幕章节目录</span>
                </button>
              </div>
            </div>

            {/* Bottom Subtle Act Overview */}
            <div className="grid w-full max-w-6xl grid-cols-2 gap-4 border-t border-white/15 pt-5 text-left text-xs text-[#E2DFD7]/75 sm:grid-cols-4">
              {acts.map((a) => (
                <button
                  key={a.actNum}
                  type="button"
                  onClick={() => handleJumpScene(a.scenes[0].id)}
                  className="group flex flex-col gap-1 border-l border-white/20 pl-3 text-left transition-colors hover:border-[#FDE047]"
                >
                  <span
                    className="text-[11px] tracking-[0.2em] text-[#FDE047]/90"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    ACT 0{a.actNum} · {formatTimecode(a.scenes[0].startSec)}
                  </span>
                  <span className="line-clamp-1 text-xs text-[#FAF9F5]/85 group-hover:text-white">
                    {a.title.split(' · ')[1] ?? a.title}
                  </span>
                </button>
              ))}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Auto-Hiding Bottom Cinema Transport Dock */}
      <AnimatePresence>
        {curtainOpen && (controlsVisible || !state.playing || drawerOpen) && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#06080D]/95 via-[#06080D]/80 to-transparent px-6 pb-5 pt-10"
          >
            {/* 24-Segment Precision Scrubber Bar */}
            <div
              role="slider"
              aria-label="影片时间轴进度条"
              aria-valuemin={0}
              aria-valuemax={TOTAL_DURATION_SEC}
              aria-valuenow={Math.round(state.globalSec)}
              tabIndex={0}
              onClick={handleScrub}
              className="group relative mb-4 h-3 w-full cursor-pointer py-1"
            >
              <div className="relative h-1 w-full bg-white/20 transition-all group-hover:h-1.5">
                {/* Scene Boundary Ticks */}
                {TIMELINE.slice(1).map((s) => (
                  <div
                    key={s.id}
                    className="absolute top-0 h-full w-px bg-[#06080D]/80"
                    style={{ left: `${(s.startSec / TOTAL_DURATION_SEC) * 100}%` }}
                  />
                ))}
                {/* Active Gold Progress Fill */}
                <div
                  className="h-full bg-[#FDE047]"
                  style={{ width: `${progressPct}%` }}
                />
                {/* Playhead Handle */}
                <div
                  className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 bg-[#FDE047] shadow-[0_0_12px_rgba(253,224,71,0.8)]"
                  style={{ left: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Transport Row */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              {/* Left Playback Controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={state.playing ? '暂停' : '播放'}
                  className="flex h-10 w-10 items-center justify-center border border-[#FDE047]/80 bg-[#FDE047] text-[#06080D] transition-colors hover:bg-[#FEF08A]"
                >
                  {state.playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
                </button>

                <button
                  type="button"
                  onClick={() => handleStepScene(-1)}
                  aria-label="上一幕"
                  className="flex h-10 w-10 items-center justify-center border border-white/15 bg-white/5 text-white/90 transition-colors hover:border-white/40 hover:bg-white/10"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => handleStepScene(1)}
                  aria-label="下一幕"
                  className="flex h-10 w-10 items-center justify-center border border-white/15 bg-white/5 text-white/90 transition-colors hover:border-white/40 hover:bg-white/10"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.seek(0);
                    engineRef.current?.play();
                  }}
                  aria-label="重播"
                  className="flex h-10 w-10 items-center justify-center border border-white/15 bg-white/5 text-white/80 transition-colors hover:border-white/40 hover:text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                {/* Timecode & Active Scene Info */}
                <div className="ml-3 flex items-baseline gap-3">
                  <span
                    className="text-sm font-bold tracking-wider text-[#FDE047]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {formatTimecode(state.globalSec)} / 04:00
                  </span>
                  <span
                    className="hidden border-l border-white/20 pl-3 text-sm font-medium text-white/95 sm:inline"
                    style={{ fontFamily: 'var(--font-sans)' }}
                  >
                    {state.sceneId} · {state.sceneTitle}
                  </span>
                  <span className="hidden text-xs text-white/55 lg:inline">
                    {state.sceneSubtitle}
                  </span>
                </div>
              </div>

              {/* Right Utilities: Mute, BPM, 24-Scene Chapters, Fullscreen */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.toggleMute();
                    revealControls();
                  }}
                  aria-label={state.muted ? '取消静音' : '静音拟音'}
                  className="flex h-10 items-center gap-1.5 border border-white/15 bg-white/5 px-3 text-xs tracking-wider text-white/85 transition-colors hover:border-white/40 hover:text-white"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {state.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
                  <span className="hidden sm:inline">{state.muted ? 'MUTED' : 'FOLEY'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleBpmCycle}
                  aria-label="切换节拍速率"
                  className="flex h-10 items-center border border-white/15 bg-white/5 px-3 text-xs tracking-wider text-white/85 transition-colors hover:border-[#FDE047]/60 hover:text-[#FDE047]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {state.bpm} BPM
                </button>

                <button
                  type="button"
                  onClick={() => setDrawerOpen((v) => !v)}
                  aria-label="展开 24 幕章节目录"
                  className={`flex h-10 items-center gap-1.5 border px-3 text-xs tracking-wider transition-colors ${
                    drawerOpen
                      ? 'border-[#FDE047] bg-[#FDE047] text-[#06080D] font-bold'
                      : 'border-white/15 bg-white/5 text-white/90 hover:border-white/40'
                  }`}
                  style={{ fontFamily: 'var(--font-sans)' }}
                >
                  <Film className="h-4 w-4" />
                  <span>{String(currentSceneIndex + 1).padStart(2, '0')}/24 幕</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  aria-label={isFullscreen ? '退出全屏' : '进入全屏'}
                  className="flex h-10 w-10 items-center justify-center border border-white/15 bg-white/5 text-white/85 transition-colors hover:border-white/40 hover:text-white"
                >
                  {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 24-Scene Director Chapter Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.aside
            initial={{ opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 32 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-white/15 bg-[#090C13]/96"
          >
            <div className="flex items-center justify-between border-b border-white/15 px-5 py-4">
              <div>
                <h2
                  className="text-base font-bold tracking-wider text-[#FAF9F5]"
                  style={{ fontFamily: 'var(--font-sans)' }}
                >
                  24 幕章节分镜目录
                </h2>
                <p
                  className="mt-0.5 text-[11px] tracking-[0.18em] text-[#FDE047]/80"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  CLICK ANY SCENE TO SEEK · 00:00 — 04:00
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="关闭目录"
                className="flex h-9 w-9 items-center justify-center border border-white/15 text-white/75 transition-colors hover:border-white/40 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
              {acts.map((act) => (
                <div key={act.actNum}>
                  <div className="mb-2.5 border-b border-white/10 pb-1.5 text-xs font-semibold tracking-wider text-[#FDE047]">
                    {act.title}
                  </div>
                  <div className="space-y-1.5">
                    {act.scenes.map((sc) => {
                      const active = sc.id === state.sceneId;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => handleJumpScene(sc.id)}
                          className={`flex w-full items-center justify-between border px-3 py-2.5 text-left transition-colors ${
                            active
                              ? 'border-[#FDE047] bg-[#FDE047]/15 text-white'
                              : 'border-white/10 bg-white/[0.02] text-white/80 hover:border-white/30 hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="min-w-0 pr-3">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-xs font-bold ${active ? 'text-[#FDE047]' : 'text-white/55'}`}
                                style={{ fontFamily: 'var(--font-mono)' }}
                              >
                                {sc.id}
                              </span>
                              <span className="truncate text-sm font-medium">{sc.title}</span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-white/50">{sc.subtitle}</p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-0.5">
                            <span
                              className="text-[11px] text-white/60"
                              style={{ fontFamily: 'var(--font-mono)' }}
                            >
                              {formatTimecode(sc.startSec)}
                            </span>
                            <span
                              className="text-[10px] uppercase text-white/40"
                              style={{ fontFamily: 'var(--font-mono)' }}
                            >
                              {sc.aspectMode} · {sc.toneMapping}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </main>
  );
}
