import type { SportId, Workout } from '../types';
import { computeStats, type OverallStats } from '../lib/stats';
import { formatInt, trimNum } from '../lib/format';

export type BadgeCategory = 'habit' | SportId;
export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'diamond' | 'special';

export type BadgeIconName =
  | 'footprints'
  | 'flame'
  | 'calendar-check'
  | 'calendar-heart'
  | 'trophy'
  | 'sparkles'
  | 'flag'
  | 'route'
  | 'award'
  | 'milestone'
  | 'medal'
  | 'infinity'
  | 'waves'
  | 'droplets'
  | 'timer'
  | 'compass'
  | 'repeat'
  | 'ship'
  | 'mountain-snow'
  | 'snowflake'
  | 'wind'
  | 'trending-down'
  | 'map'
  | 'shield'
  | 'arrow-up-from-line'
  | 'thumbs-up'
  | 'layers'
  | 'zap'
  | 'hammer'
  | 'crown'
  | 'bike'
  | 'gauge'
  | 'rocket'
  | 'trees'
  | 'signpost'
  | 'mountain';

export type BadgeMetricType =
  | 'totalSessions'
  | 'maxStreak'
  | 'maxMonthSessions'
  | 'coreSports'
  | 'sessions'
  | 'totalDistance'
  | 'maxDistance'
  | 'maxDistanceM'
  | 'totalReps'
  | 'maxReps'
  | 'maxSpeed'
  | 'totalDrop'
  | 'totalElevation';

export type BadgeUnit = '次' | '天' | '项' | 'km' | 'm' | '个' | 'km/h';

export interface BadgeDef {
  id: string;
  name: string;
  /** 解锁条件描述 */
  desc: string;
  category: BadgeCategory;
  tier: BadgeTier;
  icon: BadgeIconName;
  unit: BadgeUnit;
  metric: {
    type: BadgeMetricType;
    sport?: SportId;
    target: number;
  };
}

export interface BadgeStatus extends BadgeDef {
  /** 当前指标值（按徽章单位换算） */
  value: number;
  progress: number;
  unlocked: boolean;
  remaining: number;
  order: number;
}

export const BADGES: BadgeDef[] = [
  // ── 坚持 ──────────────────────────────────────────────
  {
    id: 'first-step',
    name: '迈出第一步',
    desc: '完成第一次运动打卡',
    category: 'habit',
    tier: 'bronze',
    icon: 'footprints',
    unit: '次',
    metric: { type: 'totalSessions', target: 1 },
  },
  {
    id: 'streak-7',
    name: '七日连击',
    desc: '连续打卡达到 7 天',
    category: 'habit',
    tier: 'silver',
    icon: 'flame',
    unit: '天',
    metric: { type: 'maxStreak', target: 7 },
  },
  {
    id: 'month-regular',
    name: '月度常客',
    desc: '单个自然月内打卡达到 12 次',
    category: 'habit',
    tier: 'silver',
    icon: 'calendar-check',
    unit: '次',
    metric: { type: 'maxMonthSessions', target: 12 },
  },
  {
    id: 'streak-30',
    name: '三十日不辍',
    desc: '连续打卡达到 30 天',
    category: 'habit',
    tier: 'gold',
    icon: 'calendar-heart',
    unit: '天',
    metric: { type: 'maxStreak', target: 30 },
  },
  {
    id: 'hundred',
    name: '百次打卡',
    desc: '累计完成 100 次训练打卡',
    category: 'habit',
    tier: 'gold',
    icon: 'trophy',
    unit: '次',
    metric: { type: 'totalSessions', target: 100 },
  },
  {
    id: 'all-round',
    name: '四项全能',
    desc: '跑步、游泳、滑雪、引体均有打卡记录',
    category: 'habit',
    tier: 'special',
    icon: 'sparkles',
    unit: '项',
    metric: { type: 'coreSports', target: 4 },
  },

  // ── 跑步 ──────────────────────────────────────────────
  {
    id: 'run-5k',
    name: '五公里破壁',
    desc: '单次跑步达到 5 公里',
    category: 'run',
    tier: 'bronze',
    icon: 'flag',
    unit: 'km',
    metric: { type: 'maxDistance', sport: 'run', target: 5 },
  },
  {
    id: 'run-10k',
    name: '十公里俱乐部',
    desc: '单次跑步达到 10 公里',
    category: 'run',
    tier: 'silver',
    icon: 'route',
    unit: 'km',
    metric: { type: 'maxDistance', sport: 'run', target: 10 },
  },
  {
    id: 'run-half',
    name: '半马勋章',
    desc: '单次跑步完成半程马拉松 21.1 公里',
    category: 'run',
    tier: 'gold',
    icon: 'award',
    unit: 'km',
    metric: { type: 'maxDistance', sport: 'run', target: 21.0975 },
  },
  {
    id: 'run-100',
    name: '百公里跑者',
    desc: '累计跑步里程达到 100 公里',
    category: 'run',
    tier: 'gold',
    icon: 'milestone',
    unit: 'km',
    metric: { type: 'totalDistance', sport: 'run', target: 100 },
  },
  {
    id: 'run-full',
    name: '全马传奇',
    desc: '单次跑步完成全程马拉松 42.2 公里',
    category: 'run',
    tier: 'diamond',
    icon: 'medal',
    unit: 'km',
    metric: { type: 'maxDistance', sport: 'run', target: 42.195 },
  },
  {
    id: 'run-500',
    name: '千里之行',
    desc: '累计跑步里程达到 500 公里',
    category: 'run',
    tier: 'diamond',
    icon: 'infinity',
    unit: 'km',
    metric: { type: 'totalDistance', sport: 'run', target: 500 },
  },

  // ── 游泳 ──────────────────────────────────────────────
  {
    id: 'swim-first',
    name: '入水为鱼',
    desc: '完成第一次游泳打卡',
    category: 'swim',
    tier: 'bronze',
    icon: 'waves',
    unit: '次',
    metric: { type: 'sessions', sport: 'swim', target: 1 },
  },
  {
    id: 'swim-1k',
    name: '千米泳者',
    desc: '单次游泳达到 1,000 米',
    category: 'swim',
    tier: 'bronze',
    icon: 'droplets',
    unit: 'm',
    metric: { type: 'maxDistanceM', sport: 'swim', target: 1000 },
  },
  {
    id: 'swim-2k',
    name: '两千米长泳',
    desc: '单次游泳达到 2,000 米',
    category: 'swim',
    tier: 'silver',
    icon: 'timer',
    unit: 'm',
    metric: { type: 'maxDistanceM', sport: 'swim', target: 2000 },
  },
  {
    id: 'swim-10k',
    name: '万米泳将',
    desc: '累计游泳达到 10 公里',
    category: 'swim',
    tier: 'silver',
    icon: 'compass',
    unit: 'km',
    metric: { type: 'totalDistance', sport: 'swim', target: 10 },
  },
  {
    id: 'swim-30',
    name: '泳池常客',
    desc: '累计完成 30 次游泳训练',
    category: 'swim',
    tier: 'gold',
    icon: 'repeat',
    unit: '次',
    metric: { type: 'sessions', sport: 'swim', target: 30 },
  },
  {
    id: 'swim-50k',
    name: '横渡海峡',
    desc: '累计游泳达到 50 公里',
    category: 'swim',
    tier: 'diamond',
    icon: 'ship',
    unit: 'km',
    metric: { type: 'totalDistance', sport: 'swim', target: 50 },
  },

  // ── 滑雪 ──────────────────────────────────────────────
  {
    id: 'ski-first',
    name: '初登雪场',
    desc: '完成第一次滑雪打卡',
    category: 'ski',
    tier: 'bronze',
    icon: 'mountain-snow',
    unit: '次',
    metric: { type: 'sessions', sport: 'ski', target: 1 },
  },
  {
    id: 'ski-50',
    name: '雪道新星',
    desc: '累计滑雪达到 50 公里',
    category: 'ski',
    tier: 'bronze',
    icon: 'snowflake',
    unit: 'km',
    metric: { type: 'totalDistance', sport: 'ski', target: 50 },
  },
  {
    id: 'ski-100',
    name: '百公里雪迹',
    desc: '累计滑雪达到 100 公里',
    category: 'ski',
    tier: 'silver',
    icon: 'map',
    unit: 'km',
    metric: { type: 'totalDistance', sport: 'ski', target: 100 },
  },
  {
    id: 'ski-speed',
    name: '御风而行',
    desc: '单次滑雪最高速度达到 50 km/h',
    category: 'ski',
    tier: 'silver',
    icon: 'wind',
    unit: 'km/h',
    metric: { type: 'maxSpeed', sport: 'ski', target: 50 },
  },
  {
    id: 'ski-drop',
    name: '落差五千',
    desc: '累计垂直落差达到 5,000 米',
    category: 'ski',
    tier: 'gold',
    icon: 'trending-down',
    unit: 'm',
    metric: { type: 'totalDrop', sport: 'ski', target: 5000 },
  },
  {
    id: 'ski-300',
    name: '雪山大神',
    desc: '累计滑雪达到 300 公里',
    category: 'ski',
    tier: 'diamond',
    icon: 'shield',
    unit: 'km',
    metric: { type: 'totalDistance', sport: 'ski', target: 300 },
  },

  // ── 引体向上 ──────────────────────────────────────────
  {
    id: 'pullup-first',
    name: '第一个引体',
    desc: '完成第一次引体向上训练',
    category: 'pullup',
    tier: 'bronze',
    icon: 'arrow-up-from-line',
    unit: '次',
    metric: { type: 'sessions', sport: 'pullup', target: 1 },
  },
  {
    id: 'pullup-10',
    name: '十全十美',
    desc: '单次训练完成 10 个引体向上',
    category: 'pullup',
    tier: 'bronze',
    icon: 'thumbs-up',
    unit: '个',
    metric: { type: 'maxReps', sport: 'pullup', target: 10 },
  },
  {
    id: 'pullup-100',
    name: '百次积累',
    desc: '累计完成 100 个引体向上',
    category: 'pullup',
    tier: 'silver',
    icon: 'layers',
    unit: '个',
    metric: { type: 'totalReps', sport: 'pullup', target: 100 },
  },
  {
    id: 'pullup-20',
    name: '二十连击',
    desc: '单次训练完成 20 个引体向上',
    category: 'pullup',
    tier: 'silver',
    icon: 'zap',
    unit: '个',
    metric: { type: 'maxReps', sport: 'pullup', target: 20 },
  },
  {
    id: 'pullup-1000',
    name: '千锤百炼',
    desc: '累计完成 1,000 个引体向上',
    category: 'pullup',
    tier: 'gold',
    icon: 'hammer',
    unit: '个',
    metric: { type: 'totalReps', sport: 'pullup', target: 1000 },
  },
  {
    id: 'pullup-3000',
    name: '引体之王',
    desc: '累计完成 3,000 个引体向上',
    category: 'pullup',
    tier: 'diamond',
    icon: 'crown',
    unit: '个',
    metric: { type: 'totalReps', sport: 'pullup', target: 3000 },
  },

  // ── 骑行 ──────────────────────────────────────────────
  {
    id: 'cycle-50',
    name: '追风骑手',
    desc: '累计骑行达到 50 公里',
    category: 'cycle',
    tier: 'bronze',
    icon: 'bike',
    unit: 'km',
    metric: { type: 'totalDistance', sport: 'cycle', target: 50 },
  },
  {
    id: 'cycle-100',
    name: '百公里骑行',
    desc: '单次骑行达到 100 公里',
    category: 'cycle',
    tier: 'gold',
    icon: 'gauge',
    unit: 'km',
    metric: { type: 'maxDistance', sport: 'cycle', target: 100 },
  },
  {
    id: 'cycle-500',
    name: '骑行千里',
    desc: '累计骑行达到 500 公里',
    category: 'cycle',
    tier: 'diamond',
    icon: 'rocket',
    unit: 'km',
    metric: { type: 'totalDistance', sport: 'cycle', target: 500 },
  },

  // ── 徒步 ──────────────────────────────────────────────
  {
    id: 'hike-20',
    name: '山野行者',
    desc: '累计徒步达到 20 公里',
    category: 'hike',
    tier: 'bronze',
    icon: 'trees',
    unit: 'km',
    metric: { type: 'totalDistance', sport: 'hike', target: 20 },
  },
  {
    id: 'hike-100',
    name: '百公里徒步',
    desc: '累计徒步达到 100 公里',
    category: 'hike',
    tier: 'silver',
    icon: 'signpost',
    unit: 'km',
    metric: { type: 'totalDistance', sport: 'hike', target: 100 },
  },
  {
    id: 'hike-2000',
    name: '登高望远',
    desc: '累计爬升达到 2,000 米',
    category: 'hike',
    tier: 'gold',
    icon: 'mountain',
    unit: 'm',
    metric: { type: 'totalElevation', sport: 'hike', target: 2000 },
  },
];

export const CATEGORY_LABELS: Record<BadgeCategory, string> = {
  habit: '坚持',
  run: '跑步',
  swim: '游泳',
  ski: '滑雪',
  pullup: '引体',
  cycle: '骑行',
  hike: '徒步',
};

export const CATEGORY_ORDER: BadgeCategory[] = [
  'habit',
  'run',
  'swim',
  'ski',
  'pullup',
  'cycle',
  'hike',
];

export interface TierMeta {
  label: string;
  gradient: string;
  ink: string;
  glow: string;
}

export const TIER_META: Record<BadgeTier, TierMeta> = {
  bronze: {
    label: '青铜',
    gradient: 'linear-gradient(145deg, #F6BE97 0%, #D5864E 46%, #9A5A2C 100%)',
    ink: '#3B1D0B',
    glow: 'rgba(224, 142, 86, 0.42)',
  },
  silver: {
    label: '白银',
    gradient: 'linear-gradient(145deg, #FFFFFF 0%, #CBD6E6 46%, #8796AE 100%)',
    ink: '#1E293B',
    glow: 'rgba(203, 214, 230, 0.38)',
  },
  gold: {
    label: '黄金',
    gradient: 'linear-gradient(145deg, #FFF2AE 0%, #FFD25E 44%, #E08E22 100%)',
    ink: '#442803',
    glow: 'rgba(255, 200, 87, 0.45)',
  },
  diamond: {
    label: '钻石',
    gradient: 'linear-gradient(145deg, #C8FBFF 0%, #8FD6FF 36%, #8E9BFF 74%, #C28CFF 100%)',
    ink: '#111A46',
    glow: 'rgba(142, 155, 255, 0.48)',
  },
  special: {
    label: '特别',
    gradient: 'linear-gradient(145deg, #E5FF8A 0%, #9CF3C8 36%, #6FD6FF 72%, #C4A6FF 100%)',
    ink: '#0E2414',
    glow: 'rgba(156, 243, 200, 0.42)',
  },
};

export function getMetricValue(
  metric: BadgeDef['metric'],
  stats: OverallStats,
): number {
  switch (metric.type) {
    case 'totalSessions':
      return stats.totalSessions;
    case 'maxStreak':
      return stats.longestStreak;
    case 'maxMonthSessions':
      return stats.maxMonthSessions;
    case 'coreSports':
      return stats.coreSportsCount;
    default:
      break;
  }
  const sport = metric.sport ?? 'run';
  const s = stats.bySport[sport];
  switch (metric.type) {
    case 'sessions':
      return s.sessions;
    case 'totalDistance':
      return s.distanceKm;
    case 'maxDistance':
      return s.maxDistanceKm;
    case 'maxDistanceM':
      return s.maxDistanceKm * 1000;
    case 'totalReps':
      return s.totalReps;
    case 'maxReps':
      return s.maxReps;
    case 'maxSpeed':
      return s.maxSpeed;
    case 'totalDrop':
      return s.totalDrop;
    case 'totalElevation':
      return s.totalElevation;
  }
}

export function evaluateBadges(stats: OverallStats): BadgeStatus[] {
  return BADGES.map((def, index) => {
    const value = getMetricValue(def.metric, stats);
    const target = def.metric.target;
    const unlocked = value >= target - 1e-9;
    return {
      ...def,
      value,
      progress: unlocked ? 1 : Math.max(0, Math.min(1, value / target)),
      unlocked,
      remaining: unlocked ? 0 : Math.max(0, target - value),
      order: index,
    };
  });
}

export function countUnlocked(statuses: BadgeStatus[]): number {
  return statuses.reduce((n, s) => n + (s.unlocked ? 1 : 0), 0);
}

/** 即将解锁：有进度且进度最高的在前，不足时补充尚未开始的徽章 */
export function getUpcomingBadges(statuses: BadgeStatus[], limit = 3): BadgeStatus[] {
  const locked = statuses.filter((s) => !s.unlocked);
  const started = locked
    .filter((s) => s.value > 0)
    .sort((a, b) => b.progress - a.progress || a.order - b.order);
  const fresh = locked
    .filter((s) => s.value <= 0)
    .sort((a, b) => a.order - b.order);
  return [...started, ...fresh].slice(0, limit);
}

export function formatBadgeValue(value: number, unit: BadgeUnit): string {
  switch (unit) {
    case 'km':
      return `${trimNum(value, 2)} km`;
    case 'm':
      return `${formatInt(value)} m`;
    case 'km/h':
      return `${trimNum(value, 1)} km/h`;
    default:
      return `${formatInt(value)} ${unit}`;
  }
}

export function formatBadgeRemaining(remaining: number, unit: BadgeUnit): string {
  if (unit === 'm' || unit === '个' || unit === '次' || unit === '天' || unit === '项') {
    return `${formatInt(Math.ceil(remaining - 1e-9))} ${unit}`;
  }
  return formatBadgeValue(remaining, unit);
}

/** 未解锁时最大显示 99%，避免四舍五入成 100% */
export function progressPercent(status: BadgeStatus): number {
  if (status.unlocked) return 100;
  return Math.min(99, Math.round(status.progress * 100));
}

/** 按时间顺序回放记录，计算每枚徽章首次解锁的日期 */
export function computeUnlockDates(workouts: Workout[]): Record<string, string> {
  const sorted = [...workouts].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.createdAt - b.createdAt;
  });
  const result: Record<string, string> = {};
  const prefix: Workout[] = [];
  let remaining = BADGES.length;
  for (const w of sorted) {
    prefix.push(w);
    if (remaining <= 0) break;
    const statuses = evaluateBadges(computeStats(prefix));
    for (const s of statuses) {
      if (s.unlocked && !result[s.id]) {
        result[s.id] = w.date;
        remaining -= 1;
      }
    }
  }
  return result;
}

export function badgeProgressText(status: BadgeStatus): string {
  if (status.unlocked) return '已解锁';
  if (status.value <= 0) return '尚未开始';
  return `${formatBadgeValue(status.value, status.unit)} / ${formatBadgeValue(
    status.metric.target,
    status.unit,
  )}`;
}

// ── 等级 ──────────────────────────────────────────────────

export interface LevelDef {
  level: number;
  name: string;
  en: string;
  min: number;
}

export const LEVELS: LevelDef[] = [
  { level: 1, name: '初行者', en: 'ROOKIE', min: 0 },
  { level: 2, name: '进阶者', en: 'BUILDER', min: 5 },
  { level: 3, name: '挑战者', en: 'CHALLENGER', min: 12 },
  { level: 4, name: '突破者', en: 'BREAKER', min: 20 },
  { level: 5, name: '传奇', en: 'LEGEND', min: 28 },
];

export interface LevelInfo {
  current: LevelDef;
  next: LevelDef | null;
  /** 当前等级内的进度 0~1 */
  progress: number;
  toNext: number;
}

export function getLevelInfo(unlockedCount: number): LevelInfo {
  let current = LEVELS[0];
  for (const l of LEVELS) {
    if (unlockedCount >= l.min) current = l;
  }
  const next = LEVELS.find((l) => l.level === current.level + 1) ?? null;
  if (!next) return { current, next: null, progress: 1, toNext: 0 };
  const progress = (unlockedCount - current.min) / (next.min - current.min);
  return {
    current,
    next,
    progress: Math.max(0, Math.min(1, progress)),
    toNext: Math.max(0, next.min - unlockedCount),
  };
}
