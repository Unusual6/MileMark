import type {
  BuiltinSportId,
  CustomSport,
  LegacySportId,
  MoodId,
  PresetSportId,
  PullupType,
  SportIconKey,
  SportId,
  SportMetric,
  Workout,
} from '../types';
import { formatDuration, formatHours } from '../lib/date';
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
  /** 主要记录方式 */
  metric: SportMetric;
  /** 图标 */
  icon: SportIconKey;
  /** 是否为打卡表单里的预设运动（已下线的旧类型为 false） */
  preset: boolean;
}

export const SPORTS: Record<BuiltinSportId, SportConfig> = {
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
    metric: 'distance',
    icon: 'run',
    preset: false,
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
    metric: 'distance',
    icon: 'swim',
    preset: true,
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
    metric: 'distance',
    icon: 'ski',
    preset: true,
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
    metric: 'reps',
    icon: 'pullup',
    preset: true,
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
    metric: 'distance',
    icon: 'cycle',
    preset: false,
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
    metric: 'distance',
    icon: 'hike',
    preset: true,
  },
};

/** 已下线的内置类型（保留用于解析历史记录） */
export const LEGACY_SPORT_IDS: LegacySportId[] = ['run', 'cycle'];
/** 打卡表单里可选的预设运动 */
export const PRESET_SPORT_IDS: PresetSportId[] = ['swim', 'ski', 'pullup', 'hike'];
/** 全部内置运动（含 legacy） */
export const SPORT_IDS: BuiltinSportId[] = [
  'run',
  'swim',
  'ski',
  'pullup',
  'cycle',
  'hike',
];
export const CORE_SPORTS: PresetSportId[] = [...PRESET_SPORT_IDS];

export const MAX_CUSTOM_SPORTS = 12;
/** 自定义运动 ID：custom- + 4~24 位小写字母数字 */
export const CUSTOM_SPORT_ID_RE = /^custom-[a-z0-9]{4,24}$/;

export function isCustomSportId(id: string): boolean {
  return CUSTOM_SPORT_ID_RE.test(id);
}

export function isBuiltinSport(id: string): id is BuiltinSportId {
  return Object.prototype.hasOwnProperty.call(SPORTS, id);
}

export const CUSTOM_SPORT_COLORS: string[] = [
  '#FF7A5C',
  '#38C6F4',
  '#9AA8FF',
  '#FFC857',
  '#F472B6',
  '#4ADE80',
  '#A78BFA',
  '#2DD4BF',
  '#FB923C',
  '#E879F9',
  '#FACC15',
  '#60A5FA',
];

export const CUSTOM_SPORT_ICONS: { key: SportIconKey; label: string }[] = [
  { key: 'dumbbell', label: '力量' },
  { key: 'heart-pulse', label: '有氧' },
  { key: 'flame', label: '燃脂' },
  { key: 'activity', label: '运动' },
  { key: 'timer', label: '计时' },
  { key: 'yoga', label: '拉伸' },
  { key: 'run', label: '跑步' },
  { key: 'cycle', label: '骑行' },
  { key: 'swim', label: '游泳' },
  { key: 'ski', label: '滑雪' },
  { key: 'pullup', label: '引体' },
  { key: 'hike', label: '徒步' },
];

export const SPORT_ICON_KEYS: SportIconKey[] = CUSTOM_SPORT_ICONS.map((item) => item.key);

export const CUSTOM_METRICS: { id: SportMetric; label: string; hint: string }[] = [
  { id: 'distance', label: '距离', hint: '记录距离与时长' },
  { id: 'reps', label: '次数', hint: '记录次数与组数' },
  { id: 'duration', label: '时长', hint: '只记录训练时长' },
];

const MET_BY_METRIC: Record<SportMetric, number> = {
  distance: 7.0,
  reps: 6.0,
  duration: 5.0,
};

export function hexToRgba(hex: string, alpha: number): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return `rgba(167, 139, 250, ${alpha})`;
  const value = parseInt(match[1], 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function customSportConfig(c: CustomSport): SportConfig {
  return {
    id: c.id,
    name: c.name,
    en: 'CUSTOM',
    tagline: '自定义项目',
    color: c.color,
    soft: hexToRgba(c.color, 0.14),
    border: hexToRgba(c.color, 0.36),
    glow: hexToRgba(c.color, 0.32),
    met: MET_BY_METRIC[c.metric] ?? 6.0,
    metric: c.metric,
    icon: c.icon,
    preset: false,
  };
}

function fallbackSportConfig(id: SportId): SportConfig {
  const color = '#A78BFA';
  return {
    id,
    name: '自定义运动',
    en: 'CUSTOM',
    tagline: '自定义项目',
    color,
    soft: hexToRgba(color, 0.14),
    border: hexToRgba(color, 0.36),
    glow: hexToRgba(color, 0.32),
    met: 6.0,
    metric: 'duration',
    icon: 'activity',
    preset: false,
  };
}

/** 按 ID 解析运动配置：内置（含 legacy）→ 自定义 → 兜底 */
export function sportConfig(
  id: SportId,
  customSports: readonly CustomSport[] = [],
): SportConfig {
  if (isBuiltinSport(id)) return SPORTS[id];
  const custom = customSports.find((c) => c.id === id);
  if (custom) return customSportConfig(custom);
  return fallbackSportConfig(id);
}

/** 引体向上的动作类型选项 */
export const PULLUP_VARIANTS: { id: PullupType; label: string }[] = [
  { id: 'pullup', label: '引体向上' },
  { id: 'muscleup', label: '双力臂' },
];

/** 打卡表单可选的运动（预设 + 自定义，不含已下线的旧类型），支持自定义排序 */
export function selectableSportIds(
  customSports: readonly CustomSport[] = [],
  sportOrder: readonly SportId[] = [],
): SportId[] {
  const base: SportId[] = [...PRESET_SPORT_IDS, ...customSports.map((c) => c.id)];
  if (sportOrder.length === 0) return base;
  const valid = new Set<SportId>(base);
  const out: SportId[] = [];
  for (const id of sportOrder) {
    if (valid.has(id) && !out.includes(id)) out.push(id);
  }
  for (const id of base) {
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** 展示用运动列表：预设 + 自定义 + 历史记录里出现过的旧类型/未知自定义，支持自定义排序 */
export function visibleSportIds(
  customSports: readonly CustomSport[] = [],
  presentSports: Iterable<SportId> = [],
  sportOrder: readonly SportId[] = [],
): SportId[] {
  const out = selectableSportIds(customSports, sportOrder);
  const seen = new Set<SportId>(out);
  for (const id of presentSports) {
    if (seen.has(id)) continue;
    if (!isBuiltinSport(id) && !isCustomSportId(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/** 按次数记录项目的单位：引体向上用「个」，其余用「次」 */
export function repsUnit(sport: SportId): string {
  return sport === 'pullup' ? '个' : '次';
}

/** 引体单组最大次数：优先取每组明细，旧记录回退为总次数/组数平均 */
export function maxSetReps(w: Workout): number | undefined {
  if (w.repSets && w.repSets.length > 0) return Math.max(...w.repSets);
  if (w.sets && w.reps) return w.reps / w.sets;
  if (w.reps && w.reps > 0) return w.reps;
  return undefined;
}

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
export function primaryMetric(
  w: Workout,
  customSports: readonly CustomSport[] = [],
): { value: string; unit: string } {
  if (w.sport === 'swim') {
    return { value: formatInt((w.distanceKm ?? 0) * 1000), unit: 'm' };
  }
  const cfg = sportConfig(w.sport, customSports);
  switch (cfg.metric) {
    case 'reps':
      return { value: formatInt(w.reps ?? 0), unit: repsUnit(w.sport) };
    case 'duration':
      return w.durationMin >= 60
        ? { value: trimNum(w.durationMin / 60, 1), unit: '小时' }
        : { value: trimNum(w.durationMin, 1), unit: '分钟' };
    default:
      return { value: trimNum(w.distanceKm ?? 0, 2), unit: 'km' };
  }
}

export interface SportTotals {
  distanceKm: number;
  totalReps: number;
  durationMin: number;
}

/** 项目累计成绩（如 235.5 km / 285 个 / 12.5 小时） */
export function formatSportTotal(
  sport: SportId,
  totals: SportTotals,
  customSports: readonly CustomSport[] = [],
): string {
  const cfg = sportConfig(sport, customSports);
  if (cfg.metric === 'reps') return `${formatInt(totals.totalReps)} ${repsUnit(sport)}`;
  if (cfg.metric === 'duration') {
    return totals.durationMin >= 60
      ? `${formatHours(totals.durationMin)} 小时`
      : `${formatInt(totals.durationMin)} 分钟`;
  }
  return `${totals.distanceKm.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} km`;
}

/** 记录卡片标题 */
export function workoutTitle(w: Workout, customSports: readonly CustomSport[] = []): string {
  switch (w.sport) {
    case 'run':
      return '跑步训练';
    case 'swim':
      return w.stroke ? `${w.stroke}训练` : '游泳训练';
    case 'ski':
      return w.resort?.trim() ? w.resort.trim() : '滑雪训练';
    case 'pullup':
      return w.pullupType === 'muscleup' ? '双力臂' : '引体向上';
    case 'cycle':
      return '骑行训练';
    case 'hike':
      return '户外徒步';
    default: {
      const name = sportConfig(w.sport, customSports).name;
      return name.endsWith('训练') ? name : `${name}训练`;
    }
  }
}

/** 记录卡片上的次要指标 */
export function workoutCardMeta(w: Workout, customSports: readonly CustomSport[] = []): string[] {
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
      const bestSet = maxSetReps(w);
      if (w.repSets && w.repSets.length > 0 && bestSet !== undefined) {
        items.push(`单组最多 ${formatInt(bestSet)} 个`);
      } else if (w.sets && w.reps) {
        items.push(`每组约 ${trimNum(w.reps / w.sets, 1)} 个`);
      }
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
    default: {
      const metric = sportConfig(w.sport, customSports).metric;
      if (metric === 'reps') {
        if (w.sets) items.push(`${w.sets} 组`);
        if (w.sets && w.reps) {
          items.push(`每组约 ${trimNum(w.reps / w.sets, 1)} ${repsUnit(w.sport)}`);
        }
        if (w.durationMin > 0) items.push(`用时 ${formatDuration(w.durationMin)}`);
      } else if (metric === 'distance') {
        items.push(`用时 ${formatDuration(w.durationMin)}`);
        const speed = avgSpeedKmh(w.distanceKm ?? 0, w.durationMin);
        if (speed > 0) items.push(`均速 ${trimNum(speed, 1)} km/h`);
      }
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
export function workoutDetailItems(
  w: Workout,
  customSports: readonly CustomSport[] = [],
  allWorkouts?: readonly Workout[],
): DetailItem[] {
  const items: DetailItem[] = [];
  const kcal = estimateCalories(w, customSports);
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
      items.push({
        label: '动作类型',
        value: w.pullupType === 'muscleup' ? '双力臂' : '引体向上',
      });
      if (w.sets) items.push({ label: '完成组数', value: `${w.sets} 组` });
      const bestSet = maxSetReps(w);
      if (w.repSets && w.repSets.length > 0) {
        items.push({
          label: '每组次数',
          value: `${w.repSets.map(formatInt).join(' / ')} 个`,
        });
        if (bestSet !== undefined) {
          items.push({ label: '单组最多', value: `${formatInt(bestSet)} 个` });
        }
      } else if (w.sets && w.reps) {
        items.push({ label: '每组平均', value: `${trimNum(w.reps / w.sets, 1)} 个` });
      }
      if (allWorkouts) {
        const variant = w.pullupType === 'muscleup' ? 'muscleup' : 'pullup';
        const dayTotal = allWorkouts.reduce((sum, x) => {
          if (x.sport !== 'pullup' || x.date !== w.date) return sum;
          const xVariant = x.pullupType === 'muscleup' ? 'muscleup' : 'pullup';
          return xVariant === variant ? sum + (x.reps ?? 0) : sum;
        }, 0);
        if (dayTotal > 0) items.push({ label: '当日总量', value: `${formatInt(dayTotal)} 个` });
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
    default: {
      const metric = sportConfig(w.sport, customSports).metric;
      if (metric === 'reps') {
        if (w.sets) items.push({ label: '完成组数', value: `${w.sets} 组` });
        if (w.sets && w.reps) {
          items.push({
            label: '每组平均',
            value: `${trimNum(w.reps / w.sets, 1)} ${repsUnit(w.sport)}`,
          });
        }
        if (w.durationMin > 0) {
          items.push({ label: '训练时长', value: formatDuration(w.durationMin) });
        }
      } else if (metric === 'distance') {
        items.push({ label: '训练时长', value: formatDuration(w.durationMin) });
        const speed = avgSpeedKmh(w.distanceKm ?? 0, w.durationMin);
        if (speed > 0) items.push({ label: '平均速度', value: `${trimNum(speed, 1)} km/h` });
      } else {
        items.push({ label: '训练时长', value: formatDuration(w.durationMin) });
      }
      break;
    }
  }
  items.push({ label: '消耗（估算）', value: `${formatInt(kcal)} 千卡` });
  return items;
}

/** 按 65kg 体重与 MET 估算热量（千卡） */
export function estimateCalories(
  w: Workout,
  customSports: readonly CustomSport[] = [],
): number {
  const cfg = sportConfig(w.sport, customSports);
  if (cfg.metric === 'reps' && w.durationMin <= 0) {
    return Math.round((w.reps ?? 0) * 0.6);
  }
  return Math.round(cfg.met * 65 * (w.durationMin / 60));
}

/** 带小数的数字输入显示（去掉末尾 0），用于表单占位 */
export function inputNumberString(n: number | undefined, digits = 2): string {
  if (n === undefined || Number.isNaN(n)) return '';
  return trimNum(n, digits);
}
