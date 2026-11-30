/**
 * 240.0s / 24-Scene / 120 BPM Master Timeline & Atomic SceneRenderProfile Registry.
 * - Every transition type strictly <= 3 uses across the entire film (no overused shutter cuts).
 * - Monotonic overlapping transition windows: localSecB advances seamlessly from 0.0s -> transDur
 *   and hands off cleanly into sceneB's solo localSecA = transDur (ZERO rewind jump).
 * - Strict 240.0s total duration with Act boundaries anchored at 00:00, 01:00, 02:00, 03:00.
 */

export type AspectMode = '16:9' | '1:1' | '2.39:1';
export type ToneMappingMode = 'agx' | 'aces' | 'none';
export type TransitionType =
  | 'none'
  | 'portal'
  | 'tear'
  | 'wash'
  | 'flaps'
  | 'slam'
  | 'daybreak'
  | 'shutter'
  | 'line'
  | 'fold';

export interface SceneRenderProfile {
  id: string;
  index: number;
  act: 1 | 2 | 3 | 4;
  title: string;
  subtitle: string;
  startSec: number;
  durationSec: number;
  aspectMode: AspectMode;
  toneMapping: ToneMappingMode;
  exposure: number;
  bloom: { enabled: boolean; threshold: number; intensity: number; radius: number };
  fog: { enabled: boolean; mode: 'none' | 'linear' | 'height'; density: number; color: string };
  dof: { enabled: boolean; focusDist: number; aperture: number };
  cameraFocalMm: 24 | 35 | 50 | 85 | 135;
  transitionOut: TransitionType;
  transitionDurationSec: number;
}

export const SUPPORTED_BPMS = [115, 120, 124] as const;
export type SupportedBpm = (typeof SUPPORTED_BPMS)[number];
export const DEFAULT_BPM: SupportedBpm = 120;
export const TOTAL_DURATION_SEC = 240.0;

export const ACT_TITLES: Record<1 | 2 | 3 | 4, string> = {
  1: '第一篇章 · 真实温度启幕 × 27年底盘与四万校友星海',
  2: '第二篇章 · 平台数字化转型 × 万物互联与数字基建',
  3: '第三篇章 · 深度拆解为什么要出海 × 到底如何合规',
  4: '第四篇章 · 企业级 AI 先进生产力 × 未来 2–3 年格局',
};

const RAW_SCENES: Array<Omit<SceneRenderProfile, 'index' | 'startSec'>> = [
  // ACT 1: 00:00 - 01:00 (step sum = 60.0s)
  {
    id: 'S01', act: 1, title: '午后阳光书桌', subtitle: '大健康企业家的时代叩问',
    durationSec: 8.0, aspectMode: '16:9', toneMapping: 'agx', exposure: 0.98,
    bloom: { enabled: true, threshold: 1.04, intensity: 0.18, radius: 0.4 },
    fog: { enabled: true, mode: 'linear', density: 0.01, color: '#EBD7BA' },
    dof: { enabled: true, focusDist: 3.1, aperture: 0.036 },
    cameraFocalMm: 50, transitionOut: 'portal', transitionDurationSec: 0.85,
  },
  {
    id: 'S02', act: 1, title: '晴空与 27 载纵深', subtitle: '为什么是商帅？',
    durationSec: 11.05, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.0,
    bloom: { enabled: true, threshold: 1.05, intensity: 0.2, radius: 0.45 },
    fog: { enabled: true, mode: 'linear', density: 0.012, color: '#8CC4F2' },
    dof: { enabled: false, focusDist: 6.0, aperture: 0 },
    cameraFocalMm: 24, transitionOut: 'daybreak', transitionDurationSec: 0.85,
  },
  {
    id: 'S03', act: 1, title: '杰出校友星海', subtitle: '三要素实体名片对数拉远成星海',
    durationSec: 13.08, aspectMode: '16:9', toneMapping: 'aces', exposure: 1.02,
    bloom: { enabled: true, threshold: 0.88, intensity: 0.45, radius: 0.55 },
    fog: { enabled: false, mode: 'none', density: 0, color: '#08111f' },
    dof: { enabled: false, focusDist: 5.0, aperture: 0 },
    cameraFocalMm: 85, transitionOut: 'line', transitionDurationSec: 0.78,
  },
  {
    id: 'S04', act: 1, title: '同窗即上下游', subtitle: '全产业链闭环与 24 省互联',
    durationSec: 10.97, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.0,
    bloom: { enabled: true, threshold: 1.06, intensity: 0.14, radius: 0.35 },
    fog: { enabled: true, mode: 'linear', density: 0.012, color: '#E3E6EB' },
    dof: { enabled: false, focusDist: 5.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'flaps', transitionDurationSec: 0.82,
  },
  {
    id: 'S05', act: 1, title: '“6+1”人文与院士智库', subtitle: '长江医创领航者 · 20+ 两院院士',
    durationSec: 10.93, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.0,
    bloom: { enabled: true, threshold: 0.96, intensity: 0.24, radius: 0.42 },
    fog: { enabled: true, mode: 'height', density: 0.022, color: '#0b332d' },
    dof: { enabled: false, focusDist: 6.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'slam', transitionDurationSec: 0.78,
  },
  {
    id: 'S06', act: 1, title: '锚定上海 · 张江药谷', subtitle: '1 万亿生物医药极核',
    durationSec: 10.83, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.0,
    bloom: { enabled: false, threshold: 1.05, intensity: 0, radius: 0 },
    fog: { enabled: true, mode: 'linear', density: 0.012, color: '#EAF838' },
    dof: { enabled: false, focusDist: 5.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'tear', transitionDurationSec: 0.78,
  },

  // ACT 2: 01:00 - 02:00 (step sum = 60.0s)
  {
    id: 'S07', act: 2, title: '手撕信息孤岛 → 52,000 点夜网', subtitle: 'AI 提前整理需求 · 让线下重逢更同频',
    durationSec: 10.82, aspectMode: '16:9', toneMapping: 'aces', exposure: 1.04,
    bloom: { enabled: true, threshold: 0.86, intensity: 0.48, radius: 0.5 },
    fog: { enabled: true, mode: 'height', density: 0.012, color: '#060d1a' },
    dof: { enabled: false, focusDist: 8.0, aperture: 0 },
    cameraFocalMm: 24, transitionOut: 'portal', transitionDurationSec: 0.82,
  },
  {
    id: 'S08', act: 2, title: 'AI 四维路由生态展台', subtitle: 'AI 提前计划饭局重点 · 兼得温度与效率',
    durationSec: 10.80, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.02,
    bloom: { enabled: true, threshold: 1.02, intensity: 0.2, radius: 0.38 },
    fog: { enabled: true, mode: 'linear', density: 0.014, color: '#EDE7F8' },
    dof: { enabled: false, focusDist: 5.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'flaps', transitionDurationSec: 0.80,
  },
  {
    id: 'S09', act: 2, title: '流量入口彻底变天', subtitle: '95% 传统科普水文失效与过滤漏斗',
    durationSec: 10.82, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.0,
    bloom: { enabled: false, threshold: 1.05, intensity: 0, radius: 0 },
    fog: { enabled: true, mode: 'linear', density: 0.012, color: '#EBE6DD' },
    dof: { enabled: false, focusDist: 5.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'wash', transitionDurationSec: 0.82,
  },
  {
    id: 'S10', act: 2, title: 'AEO 学术数字基建', subtitle: '午后阳光书房 · 0.72% → 60%（83× 跃迁）',
    durationSec: 10.76, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.0,
    bloom: { enabled: true, threshold: 1.04, intensity: 0.18, radius: 0.4 },
    fog: { enabled: true, mode: 'linear', density: 0.011, color: '#EAD8BE' },
    dof: { enabled: false, focusDist: 4.5, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'line', transitionDurationSec: 0.76,
  },
  {
    id: 'S11', act: 2, title: '上海跨境数据负面清单', subtitle: '洁净光学传输走廊 · 合规备案即出境',
    durationSec: 10.78, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.02,
    bloom: { enabled: true, threshold: 1.04, intensity: 0.18, radius: 0.36 },
    fog: { enabled: true, mode: 'linear', density: 0.016, color: '#DCF0FA' },
    dof: { enabled: false, focusDist: 5.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'slam', transitionDurationSec: 0.78,
  },
  {
    id: 'S12', act: 2, title: '双核战略宣言', subtitle: '解剖级双翼 · 左翼出海 × 右翼企业级 AI',
    durationSec: 10.84, aspectMode: '16:9', toneMapping: 'agx', exposure: 0.99,
    bloom: { enabled: true, threshold: 1.05, intensity: 0.16, radius: 0.35 },
    fog: { enabled: true, mode: 'linear', density: 0.011, color: '#F5EFE4' },
    dof: { enabled: false, focusDist: 5.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'daybreak', transitionDurationSec: 0.84,
  },

  // ACT 3: 02:00 - 03:00 (step sum = 60.0s)
  {
    id: 'S13', act: 3, title: 'AI 引爆供给无限膨胀', subtitle: '高技术 +17.6% · 机器人 +26.0% · 3D打印 +85.9%',
    durationSec: 10.78, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.0,
    bloom: { enabled: true, threshold: 0.96, intensity: 0.25, radius: 0.4 },
    fog: { enabled: true, mode: 'linear', density: 0.016, color: '#141A29' },
    dof: { enabled: false, focusDist: 7.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'tear', transitionDurationSec: 0.78,
  },
  {
    id: 'S14', act: 3, title: '供需剪刀差与 69.2% 窒息', subtitle: '16:9 → 1:1 液压黑钢墙挤压',
    durationSec: 10.74, aspectMode: '1:1', toneMapping: 'agx', exposure: 1.0,
    bloom: { enabled: false, threshold: 1.05, intensity: 0, radius: 0 },
    fog: { enabled: true, mode: 'linear', density: 0.012, color: '#F4F3EE' },
    dof: { enabled: false, focusDist: 5.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'slam', transitionDurationSec: 0.74,
  },
  {
    id: 'S15', act: 3, title: '血红残阳 → 上海灯塔', subtitle: '2.39:1 超宽银幕 · 全球 85%–92% 蓝海',
    durationSec: 10.90, aspectMode: '2.39:1', toneMapping: 'aces', exposure: 1.05,
    bloom: { enabled: true, threshold: 0.85, intensity: 0.48, radius: 0.55 },
    fog: { enabled: true, mode: 'height', density: 0.018, color: '#1b141a' },
    dof: { enabled: false, focusDist: 10.0, aperture: 0 },
    cameraFocalMm: 24, transitionOut: 'wash', transitionDurationSec: 0.90,
  },
  {
    id: 'S16', act: 3, title: '千亿 BD 海啸', subtitle: '1,356.6 亿美元 · 3D 航班翻牌与越洋航线',
    durationSec: 10.82, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.0,
    bloom: { enabled: true, threshold: 0.92, intensity: 0.28, radius: 0.4 },
    fog: { enabled: true, mode: 'linear', density: 0.014, color: '#16181d' },
    dof: { enabled: false, focusDist: 6.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'wash', transitionDurationSec: 0.82,
  },
  {
    id: 'S17', act: 3, title: '四大跨国合规暗礁', subtitle: 'BIOSECURE / FDA QMSR 74% / EU MDR / AI Act',
    durationSec: 10.82, aspectMode: '16:9', toneMapping: 'aces', exposure: 1.02,
    bloom: { enabled: true, threshold: 0.86, intensity: 0.45, radius: 0.48 },
    fog: { enabled: true, mode: 'linear', density: 0.018, color: '#160d24' },
    dof: { enabled: false, focusDist: 6.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'fold', transitionDurationSec: 0.82,
  },
  {
    id: 'S18', act: 3, title: '上海商帅四步破冰解法', subtitle: '薄荷绿算法光束贯穿四道 3D 红闸',
    durationSec: 10.72, aspectMode: '16:9', toneMapping: 'aces', exposure: 1.02,
    bloom: { enabled: true, threshold: 0.88, intensity: 0.44, radius: 0.46 },
    fog: { enabled: true, mode: 'linear', density: 0.018, color: '#052822' },
    dof: { enabled: false, focusDist: 6.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'line', transitionDurationSec: 0.72,
  },

  // ACT 4: 03:00 - 04:00 (step sum + S24 = 60.0s -> ends strictly at 240.0s)
  {
    id: 'S19', act: 4, title: '戳破 AI 泡沫：仅 6% 盈利', subtitle: '高调纯白空间 · 94 块坠渊与 6 块 24K 纯金孤碑',
    durationSec: 10.78, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.0,
    bloom: { enabled: true, threshold: 1.05, intensity: 0.16, radius: 0.35 },
    fog: { enabled: true, mode: 'linear', density: 0.011, color: '#F8FAFC' },
    dof: { enabled: false, focusDist: 8.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'tear', transitionDurationSec: 0.78,
  },
  {
    id: 'S20', act: 4, title: 'AI Agent 群脑分食卷宗山', subtitle: '9,200+ 三通道活体文档 × 镜面迷海 × Voronoi',
    durationSec: 12.82, aspectMode: '16:9', toneMapping: 'aces', exposure: 1.04,
    bloom: { enabled: true, threshold: 0.84, intensity: 0.58, radius: 0.55 },
    fog: { enabled: true, mode: 'height', density: 0.022, color: '#070b14' },
    dof: { enabled: false, focusDist: 7.0, aperture: 0 },
    cameraFocalMm: 24, transitionOut: 'fold', transitionDurationSec: 0.82,
  },
  {
    id: 'S21', act: 4, title: '企业级 AI OS 四层重构', subtitle: '真 3D 实景工作台 · 效率压缩柱与四层八角塔',
    durationSec: 10.80, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.0,
    bloom: { enabled: true, threshold: 1.05, intensity: 0.14, radius: 0.32 },
    fog: { enabled: true, mode: 'linear', density: 0.01, color: '#F6F2E9' },
    dof: { enabled: false, focusDist: 8.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'flaps', transitionDurationSec: 0.80,
  },
  {
    id: 'S22', act: 4, title: '1.0° 格局分叉 · 冰山海洋', subtitle: '水上复利增长柱阵 × 水下倒置冰山深渊',
    durationSec: 10.82, aspectMode: '16:9', toneMapping: 'agx', exposure: 1.02,
    bloom: { enabled: true, threshold: 1.02, intensity: 0.22, radius: 0.42 },
    fog: { enabled: true, mode: 'linear', density: 0.014, color: '#13315C' },
    dof: { enabled: false, focusDist: 6.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'portal', transitionDurationSec: 0.82,
  },
  {
    id: 'S23', act: 4, title: '三位一体高速棱镜总成', subtitle: '真羽毛三翼 × 色散水晶三棱镜',
    durationSec: 8.04, aspectMode: '16:9', toneMapping: 'aces', exposure: 1.06,
    bloom: { enabled: true, threshold: 0.85, intensity: 0.52, radius: 0.55 },
    fog: { enabled: true, mode: 'linear', density: 0.014, color: '#090b0f' },
    dof: { enabled: false, focusDist: 6.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'daybreak', transitionDurationSec: 0.84,
  },
  {
    id: 'S24', act: 4, title: '破晓黎明与 1.0° 宣纸落版', subtitle: '未来三年，你准备站在曲线的哪一边？',
    durationSec: 10.80, aspectMode: '16:9', toneMapping: 'aces', exposure: 1.0,
    bloom: { enabled: true, threshold: 0.96, intensity: 0.25, radius: 0.4 },
    fog: { enabled: false, mode: 'none', density: 0, color: '#faf9f5' },
    dof: { enabled: false, focusDist: 6.0, aperture: 0 },
    cameraFocalMm: 35, transitionOut: 'none', transitionDurationSec: 0,
  },
];

let cursor = 0;
export const TIMELINE: SceneRenderProfile[] = RAW_SCENES.map((s, idx) => {
  const startSec = Math.round(cursor * 1000) / 1000;
  const overlap =
    idx < RAW_SCENES.length - 1 && s.transitionOut !== 'none'
      ? s.transitionDurationSec
      : 0;
  cursor += s.durationSec - overlap;
  return { ...s, index: idx, startSec };
});

export function getTransitionCounts(): Record<TransitionType, number> {
  const counts: Record<TransitionType, number> = {
    none: 0,
    portal: 0,
    tear: 0,
    wash: 0,
    flaps: 0,
    slam: 0,
    daybreak: 0,
    shutter: 0,
    line: 0,
    fold: 0,
  };
  for (const s of TIMELINE) {
    counts[s.transitionOut]++;
  }
  return counts;
}

export interface ResolvedTimelineFrame {
  globalSec: number;
  sceneA: SceneRenderProfile;
  localSecA: number;
  sceneB: SceneRenderProfile | null;
  localSecB: number;
  inTransition: boolean;
  transitionType: TransitionType;
  transitionProgress: number;
}

export function resolveTimeline(globalSec: number): ResolvedTimelineFrame {
  const t = Math.max(0, Math.min(TOTAL_DURATION_SEC - 1e-4, globalSec));
  let sceneA = TIMELINE[TIMELINE.length - 1];
  for (let i = 0; i < TIMELINE.length; i++) {
    const s = TIMELINE[i];
    if (t >= s.startSec && t < s.startSec + s.durationSec) {
      sceneA = s;
      break;
    }
  }
  const localSecA = t - sceneA.startSec;
  const nextScene = TIMELINE[sceneA.index + 1] ?? null;
  const transDur = sceneA.transitionDurationSec;
  const transStart = sceneA.durationSec - transDur;

  if (nextScene && sceneA.transitionOut !== 'none' && transDur > 0 && localSecA >= transStart) {
    const progress = Math.max(0, Math.min(1, (localSecA - transStart) / transDur));
    // Seamless monotonic overlapping clock: t - nextScene.startSec runs 0 -> transDur,
    // then next frame sceneA becomes nextScene with localSecA continuing right from transDur!
    const localSecB = Math.max(0, t - nextScene.startSec);
    return {
      globalSec: t,
      sceneA,
      localSecA,
      sceneB: nextScene,
      localSecB,
      inTransition: true,
      transitionType: sceneA.transitionOut,
      transitionProgress: progress,
    };
  }

  return {
    globalSec: t,
    sceneA,
    localSecA,
    sceneB: null,
    localSecB: 0,
    inTransition: false,
    transitionType: 'none',
    transitionProgress: 0,
  };
}

export function getSceneById(id: string): SceneRenderProfile | undefined {
  return TIMELINE.find((s) => s.id.toUpperCase() === id.toUpperCase());
}

export function formatTimecode(sec: number): string {
  const clamped = Math.max(0, Math.min(TOTAL_DURATION_SEC, sec));
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function beatPhase(sec: number, bpm: number): { beatIndex: number; frac: number; pulse: number } {
  const beats = (sec * bpm) / 60;
  const beatIndex = Math.floor(beats);
  const frac = beats - beatIndex;
  const pulse = Math.exp(-frac * 6.5);
  return { beatIndex, frac, pulse };
}
