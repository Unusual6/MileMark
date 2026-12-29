import { CORE_SPORTS, SPORT_IDS, estimateCalories } from '../data/sports';
import type { SportId, Workout } from '../types';
import {
  addDays,
  addMonths,
  diffDays,
  startOfMonth,
  startOfWeek,
  todayKey,
} from './date';

export interface SportStat {
  sessions: number;
  durationMin: number;
  calories: number;
  distanceKm: number;
  maxDistanceKm: number;
  maxSpeed: number;
  totalDrop: number;
  totalElevation: number;
  totalReps: number;
  maxReps: number;
}

function emptySportStat(): SportStat {
  return {
    sessions: 0,
    durationMin: 0,
    calories: 0,
    distanceKm: 0,
    maxDistanceKm: 0,
    maxSpeed: 0,
    totalDrop: 0,
    totalElevation: 0,
    totalReps: 0,
    maxReps: 0,
  };
}

export interface OverallStats {
  totalSessions: number;
  activeDays: number;
  totalDurationMin: number;
  totalCalories: number;
  currentStreak: number;
  longestStreak: number;
  weekStart: string;
  weekEnd: string;
  weekCount: number;
  weekDurationMin: number;
  weekDays: boolean[];
  todayCount: number;
  monthCount: number;
  monthDurationMin: number;
  monthCalories: number;
  maxMonthSessions: number;
  coreSportsCount: number;
  bySport: Record<SportId, SportStat>;
  activeDates: Set<string>;
}

function calcStreaks(dateKeys: Set<string>, today: string): { current: number; longest: number } {
  const sorted = [...dateKeys].sort();
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const key of sorted) {
    if (prev && diffDays(key, prev) === 1) run += 1;
    else run = 1;
    if (run > longest) longest = run;
    prev = key;
  }

  // 今天还没打卡时，连续记录仍可延续到昨天
  let cursor = dateKeys.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (dateKeys.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  return { current, longest };
}

export function computeStats(workouts: Workout[], today = todayKey()): OverallStats {
  const bySport = Object.fromEntries(SPORT_IDS.map((id) => [id, emptySportStat()])) as Record<
    SportId,
    SportStat
  >;

  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const monthPrefix = today.slice(0, 7);
  const activeDates = new Set<string>();
  const monthCounts = new Map<string, number>();

  let totalSessions = 0;
  let totalDurationMin = 0;
  let totalCalories = 0;
  let weekCount = 0;
  let weekDurationMin = 0;
  let todayCount = 0;
  let monthCount = 0;
  let monthDurationMin = 0;
  let monthCalories = 0;

  for (const w of workouts) {
    const s = bySport[w.sport];
    const kcal = estimateCalories(w);
    const distance = w.distanceKm ?? 0;

    s.sessions += 1;
    s.durationMin += w.durationMin;
    s.calories += kcal;
    s.distanceKm += distance;
    if (distance > s.maxDistanceKm) s.maxDistanceKm = distance;
    if ((w.maxSpeed ?? 0) > s.maxSpeed) s.maxSpeed = w.maxSpeed ?? 0;
    s.totalDrop += w.drop ?? 0;
    s.totalElevation += w.elevation ?? 0;
    s.totalReps += w.reps ?? 0;
    if ((w.reps ?? 0) > s.maxReps) s.maxReps = w.reps ?? 0;

    totalSessions += 1;
    totalDurationMin += w.durationMin;
    totalCalories += kcal;
    activeDates.add(w.date);

    const mKey = w.date.slice(0, 7);
    monthCounts.set(mKey, (monthCounts.get(mKey) ?? 0) + 1);

    if (w.date >= weekStart && w.date <= weekEnd) {
      weekCount += 1;
      weekDurationMin += w.durationMin;
    }
    if (w.date === today) todayCount += 1;
    if (w.date.startsWith(monthPrefix)) {
      monthCount += 1;
      monthDurationMin += w.durationMin;
      monthCalories += kcal;
    }
  }

  const weekDays = Array.from({ length: 7 }, (_, i) =>
    activeDates.has(addDays(weekStart, i)),
  );
  const { current, longest } = calcStreaks(activeDates, today);
  const maxMonthSessions = monthCounts.size ? Math.max(...monthCounts.values()) : 0;
  const coreSportsCount = CORE_SPORTS.filter((id) => bySport[id].sessions > 0).length;

  return {
    totalSessions,
    activeDays: activeDates.size,
    totalDurationMin,
    totalCalories,
    currentStreak: current,
    longestStreak: longest,
    weekStart,
    weekEnd,
    weekCount,
    weekDurationMin,
    weekDays,
    todayCount,
    monthCount,
    monthDurationMin,
    monthCalories,
    maxMonthSessions,
    coreSportsCount,
    bySport,
    activeDates,
  };
}

export function sortWorkoutsDesc(workouts: Workout[]): Workout[] {
  return [...workouts].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return b.createdAt - a.createdAt;
  });
}

export interface MonthGroup {
  month: string;
  workouts: Workout[];
}

export function groupByMonth(workouts: Workout[]): MonthGroup[] {
  const sorted = sortWorkoutsDesc(workouts);
  const groups: MonthGroup[] = [];
  for (const w of sorted) {
    const month = w.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.month === month) last.workouts.push(w);
    else groups.push({ month, workouts: [w] });
  }
  return groups;
}

export interface MonthlyPoint {
  month: string;
  label: string;
  count: number;
  minutes: number;
}

/** 最近 N 个月的打卡次数（含无记录的月份） */
export function buildMonthlySeries(
  workouts: Workout[],
  months = 6,
  today = todayKey(),
): MonthlyPoint[] {
  const currentStart = startOfMonth(today);
  const counts = new Map<string, { count: number; minutes: number }>();
  for (const w of workouts) {
    const key = w.date.slice(0, 7);
    const item = counts.get(key) ?? { count: 0, minutes: 0 };
    item.count += 1;
    item.minutes += w.durationMin;
    counts.set(key, item);
  }
  const points: MonthlyPoint[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const month = addMonths(currentStart, -i).slice(0, 7);
    const item = counts.get(month) ?? { count: 0, minutes: 0 };
    points.push({
      month,
      label: `${Number(month.slice(5, 7))}月`,
      count: item.count,
      minutes: item.minutes,
    });
  }
  return points;
}

export type HeatLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatCell {
  date: string;
  sessions: number;
  minutes: number;
  level: HeatLevel;
  isFuture: boolean;
}

export interface HeatColumn {
  weekStart: string;
  days: HeatCell[];
}

export interface HeatmapData {
  columns: HeatColumn[];
  labels: { index: number; text: string }[];
  activeDays: number;
}

function heatLevel(minutes: number): HeatLevel {
  if (minutes <= 0) return 0;
  if (minutes < 30) return 1;
  if (minutes < 60) return 2;
  if (minutes < 120) return 3;
  return 4;
}

/** 最近 N 周的训练热力图（周一为每列第一格） */
export function buildHeatmap(
  workouts: Workout[],
  weeks = 18,
  today = todayKey(),
): HeatmapData {
  const dayMap = new Map<string, { sessions: number; minutes: number }>();
  for (const w of workouts) {
    const item = dayMap.get(w.date) ?? { sessions: 0, minutes: 0 };
    item.sessions += 1;
    item.minutes += w.durationMin;
    dayMap.set(w.date, item);
  }

  const currentWeekStart = startOfWeek(today);
  const firstWeekStart = addDays(currentWeekStart, -(weeks - 1) * 7);
  const columns: HeatColumn[] = [];
  const labels: { index: number; text: string }[] = [];
  let prevMonth = -1;
  let lastLabel = -10;
  let activeDays = 0;

  for (let i = 0; i < weeks; i += 1) {
    const weekStart = addDays(firstWeekStart, i * 7);
    const days: HeatCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const date = addDays(weekStart, d);
      const isFuture = date > today;
      const info = dayMap.get(date);
      const minutes = info?.minutes ?? 0;
      const sessions = info?.sessions ?? 0;
      if (!isFuture && sessions > 0) activeDays += 1;
      days.push({
        date,
        sessions,
        minutes,
        level: isFuture ? 0 : heatLevel(minutes),
        isFuture,
      });
    }
    columns.push({ weekStart, days });

    const m = Number(weekStart.slice(5, 7));
    // 相邻月份标签至少相隔 2 列，避免网格标签重叠换行
    if (i === 0 || (m !== prevMonth && i - lastLabel >= 2)) {
      labels.push({ index: i, text: `${m}月` });
      lastLabel = i;
    }
    prevMonth = m;
  }

  return { columns, labels, activeDays };
}

export interface DayBucket {
  date: string;
  workouts: Workout[];
}

export function groupByDate(workouts: Workout[]): DayBucket[] {
  const sorted = sortWorkoutsDesc(workouts);
  const buckets: DayBucket[] = [];
  for (const w of sorted) {
    const last = buckets[buckets.length - 1];
    if (last && last.date === w.date) last.workouts.push(w);
    else buckets.push({ date: w.date, workouts: [w] });
  }
  return buckets;
}
