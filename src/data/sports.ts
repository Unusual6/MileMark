import type { MoodId, SportId, Workout } from '../types';
import { formatDuration } from '../lib/date';
import {
  avgSpeedKmh,
  formatInt,
  formatPace,
  pacePer100m,
  pacePerKm,
  trimNum,
} from '../lib/format';

export interface SportConfig {
  id: SportId;
  name: string;
  en: string;
  tagline: string;
  color: string;
  soft: string;
  border: string;
  glow: string;
  /** 估算消耗使用的 MET 值（按 65kg 估算） */
  met: number;
}

export const SPORTS: Record<SportId, SportConfig> = {
  run: {
    id: 'run',
    name: '跑步',
    en: 'RUNNING',
    tagline: '每一步都算数',
    color: '#FF7A5C',
    soft: 'rgba(255, 122, 92, 0.14)',
    border: 'rgba(255, 122, 92, 0.36)',
    glow: 'rgba(255, 122, 92, 0.32)',
    met: 9.8,
  },
  swim: {
    id: 'swim',
    name: '游泳',
    en: 'SWIMMING',
    tagline: '与水同频',
    color: '#38C6F4',
    soft: 'rgba(56, 198, 244, 0.14)',
    border: 'rgba(56, 198, 244, 0.36)',
    glow: 'rgba(56, 198, 244, 0.32)',
    met: 7.0,
  },
  ski: {
    id: 'ski',
    name: '滑雪',
    en: 'SKIING',
    tagline: '向雪而行',
    color: '#9AA8FF',
    soft: 'rgba(154, 168, 255, 0.15)',
    border: 'rgba(154, 168, 255, 0.38)',
    glow: 'rgba(154, 168, 255, 0.34)',
    met: 6.2,
  },
  pullup: {
    id: 'pullup',
    name: '引体向上',
    en: 'PULL-UP',
    tagline: '向上生长',
    color: '#FFC857',
    soft: 'rgba(255, 200, 87, 0.14)',
    border: 'rgba(255, 200, 87, 0.36)',
    glow: 'rgba(255, 200, 87, 0.32)',
    met: 5.5,
  },
  cycle: {
    id: 'cycle',
    name: '骑行',
    en: 'CYCLING',
    tagline: '追风而去',
    color: '#F472B6',
    soft: 'rgba(244, 114, 182, 0.14)',
    border: 'rgba(244, 114, 182, 0.36)',
    glow: 'rgba(244, 114, 182, 0.32)',
    met: 7.5,
  },
  hike: {
    id: 'hike',
    name: '徒步',
    en: 'HIKING',
    tagline: '山野之间',
    color: '#4ADE80',
    soft: 'rgba(74, 222, 128, 0.13)',
    border: 'rgba(74, 222, 128, 0.34)',
    glow: 'rgba(74, 222, 128, 0.3)',
    met: 6.0,
  },
};

export const SPORT_IDS: SportId[] = ['run', 'swim', 'ski', 'pullup', 'cycle', 'hike'];
export const CORE_SPORTS: SportId[] = ['run', 'swim', 'ski', 'pullup'];

export interface MoodMeta {
  id: MoodId;
  label: string;
  color: string;
}

export const MOODS: MoodMeta[] = [
  { id: 'easy', label: '轻松', color: '#4ADE80' },
  { id: 'good', label: '畅快', color: '#38C6F4' },
  { id: 'push', label: '突破', color: '#FFC857' },
  { id: 'burn', label: '燃尽', color: '#F472B6' },
];

export function moodMeta(id: MoodId): MoodMeta {
  return MOODS.find((m) => m.id === id) ?? MOODS[1];
}

/** 单次记录的主要成绩展示（如 6.4 km / 1,200 m / 16 个） */
export function primaryMetric(w: Workout): { value: string; unit: string } {
  switch (w.sport) {
    case 'swim':
      return { value: formatInt((w.distanceKm ?? 0) * 1000), unit: 'm' };
    case 'pullup':
      return { value: formatInt(w.reps ?? 0), unit: '个' };
    default:
      return { value: trimNum(w.distanceKm ?? 0, 2), unit: 'km' };
  }
}

/** 项目累计成绩（如 235.5 km / 285 个） */
export function formatSportTotal(
  sport: SportId,
  totals: { distanceKm: number; totalReps: number },
): string {
  if (sport === 'pullup') return `${formatInt(totals.totalReps)} 个`;
  return `${totals.distanceKm.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} km`;
}

/** 记录卡片标题 */
export function workoutTitle(w: Workout): string {
  switch (w.sport) {
    case 'run':
      return '跑步训练';
    case 'swim':
      return w.stroke ? `${w.stroke}训练` : '游泳训练';
    case 'ski':
      return w.resort?.trim() ? w.resort.trim() : '滑雪训练';
    case 'pullup':
      return '引体向上';
    case 'cycle':
      return '骑行训练';
    case 'hike':
      return '户外徒步';
  }
}

/** 记录卡片上的次要指标 */
export function workoutCardMeta(w: Workout): string[] {
  const items: string[] = [];
  switch (w.sport) {
    case 'run': {
      items.push(`用时 ${formatDuration(w.durationMin)}`);
      const pace = pacePerKm(w.distanceKm ?? 0, w.durationMin);
      if (pace > 0) items.push(`配速 ${formatPace(pace)}/km`);
      break;
    }
    case 'swim': {
      if (w.stroke) items.unshift(w.stroke);
      items.push(`用时 ${formatDuration(w.durationMin)}`);
      const pace = pacePer100m(w.distanceKm ?? 0, w.durationMin);
      if (pace > 0) items.push(`${formatPace(pace)}/100m`);
      break;
    }
    case 'ski': {
      items.push(`用时 ${formatDuration(w.durationMin)}`);
      if (w.maxSpeed) items.push(`最高 ${trimNum(w.maxSpeed, 1)} km/h`);
      if (w.drop) items.push(`落差 ${formatInt(w.drop)} m`);
      break;
    }
    case 'pullup': {
      if (w.sets) items.push(`${w.sets} 组`);
      if (w.sets && w.reps) items.push(`每组约 ${trimNum(w.reps / w.sets, 1)} 个`);
      if (w.durationMin > 0) items.push(`用时 ${formatDuration(w.durationMin)}`);
      break;
    }
    case 'cycle': {
      items.push(`用时 ${formatDuration(w.durationMin)}`);
      const speed = avgSpeedKmh(w.distanceKm ?? 0, w.durationMin);
      if (speed > 0) items.push(`均速 ${trimNum(speed, 1)} km/h`);
      if (w.elevation) items.push(`爬升 ${formatInt(w.elevation)} m`);
      break;
    }
    case 'hike': {
      items.push(`用时 ${formatDuration(w.durationMin)}`);
      const pace = pacePerKm(w.distanceKm ?? 0, w.durationMin);
      if (pace > 0) items.push(`配速 ${formatPace(pace)}/km`);
      if (w.elevation) items.push(`爬升 ${formatInt(w.elevation)} m`);
      break;
    }
  }
  return items;
}

export interface DetailItem {
  label: string;
  value: string;
}

/** 记录详情中的完整指标网格 */
export function workoutDetailItems(w: Workout): DetailItem[] {
  const items: DetailItem[] = [];
  const kcal = estimateCalories(w);
  switch (w.sport) {
    case 'run': {
      items.push({ label: '训练时长', value: formatDuration(w.durationMin) });
      const pace = pacePerKm(w.distanceKm ?? 0, w.durationMin);
      if (pace > 0) items.push({ label: '平均配速', value: `${formatPace(pace)} /km` });
      const speed = avgSpeedKmh(w.distanceKm ?? 0, w.durationMin);
      if (speed > 0) items.push({ label: '平均速度', value: `${trimNum(speed, 1)} km/h` });
      break;
    }
    case 'swim': {
      if (w.stroke) items.push({ label: '泳姿', value: w.stroke });
      items.push({ label: '训练时长', value: formatDuration(w.durationMin) });
      const pace = pacePer100m(w.distanceKm ?? 0, w.durationMin);
      if (pace > 0) items.push({ label: '配速', value: `${formatPace(pace)} /100m` });
      break;
    }
    case 'ski': {
      items.push({ label: '训练时长', value: formatDuration(w.durationMin) });
      const speed = avgSpeedKmh(w.distanceKm ?? 0, w.durationMin);
      if (speed > 0) items.push({ label: '平均速度', value: `${trimNum(speed, 1)} km/h` });
      if (w.maxSpeed) items.push({ label: '最高速度', value: `${trimNum(w.maxSpeed, 1)} km/h` });
      if (w.drop) items.push({ label: '垂直落差', value: `${formatInt(w.drop)} m` });
      if (w.resort) items.push({ label: '雪场', value: w.resort });
      break;
    }
    case 'pullup': {
      if (w.sets) items.push({ label: '完成组数', value: `${w.sets} 组` });
      if (w.sets && w.reps) {
        items.push({ label: '每组平均', value: `${trimNum(w.reps / w.sets, 1)} 个` });
      }
      if (w.durationMin > 0) items.push({ label: '训练时长', value: formatDuration(w.durationMin) });
      break;
    }
    case 'cycle': {
      items.push({ label: '训练时长', value: formatDuration(w.durationMin) });
      const speed = avgSpeedKmh(w.distanceKm ?? 0, w.durationMin);
      if (speed > 0) items.push({ label: '平均速度', value: `${trimNum(speed, 1)} km/h` });
      if (w.elevation) items.push({ label: '累计爬升', value: `${formatInt(w.elevation)} m` });
      break;
    }
    case 'hike': {
      items.push({ label: '训练时长', value: formatDuration(w.durationMin) });
      const pace = pacePerKm(w.distanceKm ?? 0, w.durationMin);
      if (pace > 0) items.push({ label: '平均配速', value: `${formatPace(pace)} /km` });
      if (w.elevation) items.push({ label: '累计爬升', value: `${formatInt(w.elevation)} m` });
      break;
    }
  }
  items.push({ label: '消耗（估算）', value: `${formatInt(kcal)} 千卡` });
  return items;
}

/** 按 65kg 体重与 MET 估算热量（千卡） */
export function estimateCalories(w: Workout): number {
  if (w.sport === 'pullup' && w.durationMin <= 0) {
    return Math.round((w.reps ?? 0) * 0.6);
  }
  return Math.round(SPORTS[w.sport].met * 65 * (w.durationMin / 60));
}

/** 带小数的数字输入显示（去掉末尾 0），用于表单占位 */
export function inputNumberString(n: number | undefined, digits = 2): string {
  if (n === undefined || Number.isNaN(n)) return '';
  return trimNum(n, digits);
}
