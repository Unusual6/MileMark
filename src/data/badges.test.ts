import { describe, expect, test } from 'vitest';
import { isValidKey } from '../lib/date';
import { computeStats } from '../lib/stats';
import {
  BADGES,
  computeUnlockDates,
  countUnlocked,
  evaluateBadges,
  formatBadgeRemaining,
  formatBadgeValue,
  getLevelInfo,
  getUpcomingBadges,
  progressPercent,
} from './badges';
import { createDemoState } from './demo';
import { CORE_SPORTS } from './sports';

const TODAY = '2026-12-29';

describe('徽章定义', () => {
  test('共 27 枚且 id 唯一，分类数量符合规划', () => {
    expect(BADGES).toHaveLength(27);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(27);
    const counts: Record<string, number> = {};
    for (const b of BADGES) counts[b.category] = (counts[b.category] ?? 0) + 1;
    expect(counts).toEqual({ habit: 6, swim: 6, ski: 6, pullup: 6, hike: 3 });
    // 跑步、骑行已下线，不再有对应徽章
    expect(BADGES.some((b) => (b.metric.sport as string | undefined) === 'run')).toBe(false);
    expect(BADGES.some((b) => (b.metric.sport as string | undefined) === 'cycle')).toBe(false);
  });

  test('示例数据解锁 17 枚，等级与下一里程碑正确', () => {
    const demo = createDemoState(TODAY);
    const stats = computeStats(demo.workouts, TODAY, demo.profile.customSports);
    const badges = evaluateBadges(stats);
    const unlocked = countUnlocked(badges);

    expect(unlocked).toBe(17);
    expect(badges.every((b) => b.unlocked === (b.progress === 1))).toBe(true);

    const level = getLevelInfo(unlocked);
    expect(level.current.level).toBe(4);
    expect(level.current.name).toBe('突破者');
    expect(level.next?.name).toBe('传奇');
    expect(level.toNext).toBe(4);
    expect(level.progress).toBeCloseTo(2 / 6, 6);

    const upcoming = getUpcomingBadges(badges, 4);
    expect(upcoming.map((b) => b.id)).toEqual(['pullup-20', 'ski-drop', 'ski-100', 'hundred']);
    expect(progressPercent(upcoming[0])).toBe(90);
    expect(progressPercent(upcoming[1])).toBe(78);
    expect(progressPercent(upcoming[2])).toBe(77);
    expect(progressPercent(upcoming[3])).toBe(67);
  });

  test('未解锁进度不会显示为 100%', () => {
    const demo = createDemoState(TODAY);
    const badges = evaluateBadges(computeStats(demo.workouts, TODAY, demo.profile.customSports));
    const near = badges.find((b) => b.id === 'pullup-20')!;
    expect(near.unlocked).toBe(false);
    expect(near.progress).toBeCloseTo(0.9, 6);
    expect(progressPercent(near)).toBe(90);

    const fake = { ...near, progress: 0.9999, unlocked: false };
    expect(progressPercent(fake)).toBe(99);
    expect(progressPercent({ ...near, unlocked: true })).toBe(100);
  });

  test('徽章数值格式化', () => {
    expect(formatBadgeValue(9.4, 'km')).toBe('9.4 km');
    expect(formatBadgeValue(17.5, 'km')).toBe('17.5 km');
    expect(formatBadgeValue(1000, 'm')).toBe('1,000 m');
    expect(formatBadgeValue(21.0975, 'km')).toBe('21.1 km');
    expect(formatBadgeValue(18, '个')).toBe('18 个');
    expect(formatBadgeRemaining(0.6, 'km')).toBe('0.6 km');
    expect(formatBadgeRemaining(3.5975, 'km')).toBe('3.6 km');
    expect(formatBadgeRemaining(2, '个')).toBe('2 个');
    expect(formatBadgeRemaining(1100, 'm')).toBe('1,100 m');
    expect(formatBadgeRemaining(0.4, '个')).toBe('1 个');
  });

  test('按时间回放计算解锁日期', () => {
    const demo = createDemoState(TODAY);
    const stats = computeStats(demo.workouts, TODAY, demo.profile.customSports);
    const badges = evaluateBadges(stats);
    const unlockedIds = badges.filter((b) => b.unlocked).map((b) => b.id);
    const dates = computeUnlockDates(demo.workouts, demo.profile.customSports);

    expect(Object.keys(dates).sort()).toEqual([...unlockedIds].sort());
    expect(dates['first-step']).toBe('2026-10-02');
    expect(dates['streak-7']).toBe('2026-12-06');

    const workoutDates = new Set(demo.workouts.map((w) => w.date));
    for (const id of unlockedIds) {
      expect(isValidKey(dates[id])).toBe(true);
      expect(workoutDates.has(dates[id])).toBe(true);
      expect(dates[id] <= TODAY).toBe(true);
    }

    // 未解锁徽章没有日期
    for (const b of badges.filter((x) => !x.unlocked)) {
      expect(dates[b.id]).toBeUndefined();
    }
  });

  test('等级边界', () => {
    expect(getLevelInfo(0).current.level).toBe(1);
    expect(getLevelInfo(3).current.level).toBe(1);
    expect(getLevelInfo(4).current.level).toBe(2);
    expect(getLevelInfo(8).toNext).toBe(1);
    expect(getLevelInfo(9).current.level).toBe(3);
    expect(getLevelInfo(15).current.level).toBe(4);
    expect(getLevelInfo(20).toNext).toBe(1);
    expect(getLevelInfo(21).current.level).toBe(5);
    expect(getLevelInfo(21).next).toBeNull();
    expect(getLevelInfo(21).progress).toBe(1);
    expect(getLevelInfo(27).current.name).toBe('传奇');
  });

  test('单次 1000 米游泳解锁首个里程碑', () => {
    const workouts = [
      {
        id: 'w1',
        sport: 'swim' as const,
        date: TODAY,
        distanceKm: 1,
        durationMin: 30,
        mood: 'good' as const,
        createdAt: 1,
      },
    ];
    const badges = evaluateBadges(computeStats(workouts, TODAY));
    expect(countUnlocked(badges)).toBe(3);
    const ids = badges.filter((b) => b.unlocked).map((b) => b.id);
    expect(ids).toEqual(['first-step', 'swim-first', 'swim-1k']);
  });

  test('四项全能以预设核心项目为准，自定义运动不计入', () => {
    const stats = computeStats([], TODAY);
    expect(stats.coreSportsCount).toBe(0);
    expect(CORE_SPORTS).toEqual(['swim', 'ski', 'pullup', 'hike']);
    const allDef = BADGES.find((b) => b.id === 'all-round')!;
    expect(allDef.desc).toBe('游泳、滑雪、引体向上、徒步均有打卡记录');
  });
});
