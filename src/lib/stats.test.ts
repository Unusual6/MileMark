import { describe, expect, test } from 'vitest';
import { createDemoState } from '../data/demo';
import {
  addDays,
  diffDays,
  formatDuration,
  isValidKey,
  startOfWeek,
  weekdayMon0,
  weekdayShort,
} from './date';
import { buildHeatmap, buildMonthlySeries, computeStats } from './stats';
import type { Workout } from '../types';

const TODAY = '2026-12-29';

function workout(partial: Partial<Workout> & Pick<Workout, 'date' | 'sport'>): Workout {
  return {
    id: Math.random().toString(36).slice(2),
    durationMin: 30,
    mood: 'good',
    createdAt: 0,
    ...partial,
  };
}

describe('日期工具', () => {
  test('跨年加减与天数差', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffDays('2026-12-29', '2026-12-01')).toBe(28);
  });

  test('周一起始的星期与周范围', () => {
    expect(weekdayMon0('2026-12-29')).toBe(1);
    expect(weekdayMon0('2026-12-28')).toBe(0);
    expect(startOfWeek('2026-12-29')).toBe('2026-12-28');
    expect(startOfWeek('2026-12-28')).toBe('2026-12-28');
    expect(weekdayShort('2026-12-29')).toBe('周二');
  });

  test('日期 key 校验与时长格式', () => {
    expect(isValidKey('2026-12-29')).toBe(true);
    expect(isValidKey('2026-02-30')).toBe(false);
    expect(isValidKey('2026-1-1')).toBe(false);
    expect(formatDuration(45)).toBe('45 分钟');
    expect(formatDuration(60)).toBe('1 小时');
    expect(formatDuration(75)).toBe('1 小时 15 分');
  });
});

describe('computeStats', () => {
  test('空数据返回全零', () => {
    const s = computeStats([], TODAY);
    expect(s.totalSessions).toBe(0);
    expect(s.currentStreak).toBe(0);
    expect(s.longestStreak).toBe(0);
    expect(s.weekCount).toBe(0);
    expect(s.coreSportsCount).toBe(0);
    expect(s.weekDays.every((d) => d === false)).toBe(true);
  });

  test('示例数据统计与设计数值一致', () => {
    const demo = createDemoState(TODAY);
    expect(demo.workouts).toHaveLength(67);
    const s = computeStats(demo.workouts, TODAY);

    expect(s.totalSessions).toBe(67);
    expect(s.activeDays).toBe(66);
    expect(s.totalDurationMin).toBe(3510);
    expect(s.currentStreak).toBe(6);
    expect(s.longestStreak).toBe(9);
    expect(s.weekCount).toBe(3);
    expect(s.weekDays.slice(0, 2)).toEqual([true, true]);
    expect(s.todayCount).toBe(2);
    expect(s.monthCount).toBe(23);
    expect(s.maxMonthSessions).toBe(23);
    expect(s.coreSportsCount).toBe(4);

    expect(s.bySport.run.sessions).toBe(29);
    expect(s.bySport.run.distanceKm).toBeCloseTo(235.5, 5);
    expect(s.bySport.run.maxDistanceKm).toBeCloseTo(17.5, 5);

    expect(s.bySport.swim.sessions).toBe(8);
    expect(s.bySport.swim.distanceKm).toBeCloseTo(9.4, 5);
    expect(s.bySport.swim.maxDistanceKm).toBeCloseTo(2, 5);

    expect(s.bySport.ski.sessions).toBe(4);
    expect(s.bySport.ski.distanceKm).toBeCloseTo(76.8, 5);
    expect(s.bySport.ski.maxSpeed).toBeCloseTo(58.6, 5);
    expect(s.bySport.ski.totalDrop).toBe(3900);

    expect(s.bySport.pullup.sessions).toBe(19);
    expect(s.bySport.pullup.totalReps).toBe(285);
    expect(s.bySport.pullup.maxReps).toBe(18);

    expect(s.bySport.cycle.sessions).toBe(4);
    expect(s.bySport.cycle.distanceKm).toBeCloseTo(134, 5);
    expect(s.bySport.cycle.totalElevation).toBe(970);

    expect(s.bySport.hike.sessions).toBe(3);
    expect(s.bySport.hike.distanceKm).toBeCloseTo(35.6, 5);
    expect(s.bySport.hike.totalElevation).toBe(2260);
  });

  test('连续天数：今天未打卡可延续到昨天', () => {
    const workouts = [
      workout({ sport: 'run', date: '2026-12-27', distanceKm: 5 }),
      workout({ sport: 'run', date: '2026-12-28', distanceKm: 5 }),
    ];
    const s = computeStats(workouts, TODAY);
    expect(s.currentStreak).toBe(2);
    expect(s.longestStreak).toBe(2);
    expect(s.todayCount).toBe(0);
  });

  test('连续天数：中断后只计最近一段', () => {
    const workouts = [
      workout({ sport: 'run', date: '2026-12-20', distanceKm: 5 }),
      workout({ sport: 'run', date: '2026-12-21', distanceKm: 5 }),
      workout({ sport: 'run', date: '2026-12-22', distanceKm: 5 }),
      workout({ sport: 'run', date: '2026-12-29', distanceKm: 5 }),
    ];
    const s = computeStats(workouts, TODAY);
    expect(s.currentStreak).toBe(1);
    expect(s.longestStreak).toBe(3);
  });

  test('示例数据近 6 个月序列', () => {
    const demo = createDemoState(TODAY);
    const series = buildMonthlySeries(demo.workouts, 6, TODAY);
    expect(series.map((p) => p.month)).toEqual([
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(series.map((p) => p.count)).toEqual([0, 0, 0, 22, 22, 23]);
    expect(series[5].label).toBe('12月');
  });

  test('示例数据热力图：18 列、周一为首格、活跃 66 天', () => {
    const demo = createDemoState(TODAY);
    const heat = buildHeatmap(demo.workouts, 18, TODAY);
    expect(heat.columns).toHaveLength(18);
    expect(heat.activeDays).toBe(66);
    for (const col of heat.columns) {
      expect(col.days).toHaveLength(7);
      expect(weekdayMon0(col.days[0].date)).toBe(0);
    }
    const all = heat.columns.flatMap((c) => c.days);
    expect(all.some((d) => d.date === TODAY && d.sessions === 2)).toBe(true);
    expect(all.every((d) => d.level >= 0 && d.level <= 4)).toBe(true);
    expect(all.filter((d) => d.isFuture).every((d) => d.level === 0)).toBe(true);
    expect(heat.labels.length).toBeGreaterThanOrEqual(4);
    // 相邻月份标签至少相隔 2 列，避免热力图月份标签重叠换行
    for (let i = 1; i < heat.labels.length; i += 1) {
      expect(heat.labels[i].index - heat.labels[i - 1].index).toBeGreaterThanOrEqual(2);
    }
  });
});
