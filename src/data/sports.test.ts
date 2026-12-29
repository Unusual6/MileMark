import { describe, expect, test } from 'vitest';
import type { CustomSport, SportId, Workout } from '../types';
import {
  CUSTOM_SPORT_COLORS,
  MAX_CUSTOM_SPORTS,
  PRESET_SPORT_IDS,
  PULLUP_VARIANTS,
  customSportConfig,
  estimateCalories,
  formatSportTotal,
  isBuiltinSport,
  isCustomSportId,
  maxSetReps,
  repsUnit,
  selectableSportIds,
  sportConfig,
  visibleSportIds,
  workoutCardMeta,
  workoutDetailItems,
  workoutTitle,
} from './sports';

const coreSport: CustomSport = {
  id: 'custom-core01',
  name: '核心训练',
  icon: 'dumbbell',
  color: '#A78BFA',
  metric: 'reps',
  createdAt: 1000,
};

const yogaSport: CustomSport = {
  id: 'custom-yoga02',
  name: '瑜伽',
  icon: 'yoga',
  color: '#4ADE80',
  metric: 'duration',
  createdAt: 1000,
};

describe('运动类型常量与识别', () => {
  test('预设运动只保留游泳、滑雪、引体向上、徒步', () => {
    expect(PRESET_SPORT_IDS).toEqual(['swim', 'ski', 'pullup', 'hike']);
    expect(MAX_CUSTOM_SPORTS).toBe(12);
    expect(CUSTOM_SPORT_COLORS).toHaveLength(12);
  });

  test('内置类型（含已下线的跑步/骑行）与自定义 ID 识别', () => {
    expect(isBuiltinSport('run')).toBe(true);
    expect(isBuiltinSport('cycle')).toBe(true);
    expect(isBuiltinSport('swim')).toBe(true);
    expect(isBuiltinSport('custom-core01')).toBe(false);

    expect(isCustomSportId('custom-core01')).toBe(true);
    expect(isCustomSportId('custom-abcd')).toBe(true);
    expect(isCustomSportId('custom-abc')).toBe(false);
    expect(isCustomSportId('custom-ABCD')).toBe(false);
    expect(isCustomSportId('run')).toBe(false);
  });
});

describe('可选与展示运动列表', () => {
  test('selectableSportIds 不含已下线的跑步/骑行，追加自定义运动', () => {
    expect(selectableSportIds()).toEqual(PRESET_SPORT_IDS);
    expect(selectableSportIds([coreSport, yogaSport])).toEqual([
      'swim',
      'ski',
      'pullup',
      'hike',
      'custom-core01',
      'custom-yoga02',
    ]);
  });

  test('visibleSportIds 保留历史记录中出现的旧类型与未定义自定义', () => {
    const workouts: Workout[] = [
      { id: '1', sport: 'run', date: '2026-12-01', distanceKm: 5, durationMin: 30, mood: 'good', createdAt: 1 },
      { id: '2', sport: 'custom-old999', date: '2026-12-02', durationMin: 20, mood: 'good', createdAt: 1 },
      { id: '3', sport: 'custom-core01', date: '2026-12-03', reps: 10, durationMin: 8, mood: 'good', createdAt: 1 },
      { id: '4', sport: 'bogus', date: '2026-12-04', durationMin: 10, mood: 'good', createdAt: 1 },
    ];
    const ids = visibleSportIds([coreSport], workouts.map((w) => w.sport));
    expect(ids).toEqual(['swim', 'ski', 'pullup', 'hike', 'custom-core01', 'run', 'custom-old999']);
  });

  test('自定义排序优先，缺失与无效项自动补齐', () => {
    const order: SportId[] = ['pullup', 'custom-yoga02', 'bogus', 'run', 'pullup'];
    expect(selectableSportIds([coreSport, yogaSport], order)).toEqual([
      'pullup',
      'custom-yoga02',
      'swim',
      'ski',
      'hike',
      'custom-core01',
    ]);
    expect(visibleSportIds([coreSport, yogaSport], ['run'], order)).toEqual([
      'pullup',
      'custom-yoga02',
      'swim',
      'ski',
      'hike',
      'custom-core01',
      'run',
    ]);
  });
});

describe('运动配置解析', () => {
  test('自定义运动配置由颜色、图标与记录方式生成', () => {
    const cfg = customSportConfig(coreSport);
    expect(cfg).toMatchObject({
      id: 'custom-core01',
      name: '核心训练',
      en: 'CUSTOM',
      tagline: '自定义项目',
      color: '#A78BFA',
      metric: 'reps',
      icon: 'dumbbell',
      preset: false,
    });
    expect(cfg.met).toBe(6);
    expect(cfg.soft).toBe('rgba(167, 139, 250, 0.14)');
    expect(cfg.border).toBe('rgba(167, 139, 250, 0.36)');
    expect(cfg.glow).toBe('rgba(167, 139, 250, 0.32)');
    expect(customSportConfig(yogaSport).met).toBe(5);
  });

  test('sportConfig 依次解析内置、自定义与兜底配置', () => {
    expect(sportConfig('swim').name).toBe('游泳');
    expect(sportConfig('run').preset).toBe(false);
    expect(sportConfig('custom-core01', [coreSport]).name).toBe('核心训练');
    expect(sportConfig('custom-core01', [coreSport]).soft).toBe('rgba(167, 139, 250, 0.14)');

    const fallback = sportConfig('custom-unknown9', [coreSport]);
    expect(fallback).toMatchObject({
      name: '自定义运动',
      icon: 'activity',
      metric: 'duration',
      preset: false,
    });
  });
});

describe('自定义运动展示与计算', () => {
  test('次数项目单位：引体向上用「个」，其余用「次」', () => {
    expect(repsUnit('pullup')).toBe('个');
    expect(repsUnit('custom-core01')).toBe('次');
  });

  test('formatSportTotal 按记录方式输出累计成绩', () => {
    const totals = { distanceKm: 12.34, totalReps: 240, durationMin: 45 };
    expect(formatSportTotal('swim', totals)).toBe('12.3 km');
    expect(formatSportTotal('pullup', totals)).toBe('240 个');
    expect(formatSportTotal('custom-core01', totals, [coreSport])).toBe('240 次');
    expect(formatSportTotal('custom-yoga02', totals, [yogaSport])).toBe('45 分钟');
    expect(formatSportTotal('custom-yoga02', { ...totals, durationMin: 135 }, [yogaSport])).toBe(
      '2.3 小时',
    );
  });

  test('自定义运动记录标题不重复追加「训练」', () => {
    const base = { id: 'w', date: '2026-12-29', durationMin: 10, mood: 'good' as const, createdAt: 1 };
    expect(workoutTitle({ ...base, sport: 'custom-core01', reps: 10 }, [coreSport])).toBe('核心训练');
    expect(workoutTitle({ ...base, sport: 'custom-yoga02' }, [yogaSport])).toBe('瑜伽训练');
    expect(workoutTitle({ ...base, sport: 'run', distanceKm: 5 })).toBe('跑步训练');
  });

  test('引体增加双力臂动作类型：标题与详情区分', () => {
    const base = { id: 'w', date: '2026-12-29', durationMin: 10, mood: 'good' as const, createdAt: 1 };
    expect(PULLUP_VARIANTS.map((v) => v.label)).toEqual(['引体向上', '双力臂']);
    const muscleup = { ...base, sport: 'pullup', reps: 5, sets: 2, pullupType: 'muscleup' as const };
    expect(workoutTitle(muscleup)).toBe('双力臂');
    expect(workoutTitle({ ...base, sport: 'pullup', reps: 10, sets: 3 })).toBe('引体向上');
    expect(workoutDetailItems(muscleup)[0]).toEqual({ label: '动作类型', value: '双力臂' });
    expect(workoutDetailItems({ ...base, sport: 'pullup', reps: 10, sets: 3 })[0]).toEqual({
      label: '动作类型',
      value: '引体向上',
    });
  });

  test('引体按组明细：单组最多、卡片摘要与详情展示当日总量', () => {
    const base = { id: 'w', date: '2026-12-29', durationMin: 10, mood: 'good' as const, createdAt: 1 };
    const withSets: Workout = { ...base, sport: 'pullup', reps: 15, sets: 2, repSets: [8, 7] };
    const legacy: Workout = { ...base, sport: 'pullup', reps: 10, sets: 3 };

    expect(maxSetReps(withSets)).toBe(8);
    expect(maxSetReps(legacy)).toBeCloseTo(10 / 3);
    expect(maxSetReps({ ...base, sport: 'pullup', reps: 12 })).toBe(12);
    expect(maxSetReps({ ...base, sport: 'pullup' })).toBeUndefined();

    expect(workoutCardMeta(withSets)).toEqual(['2 组', '单组最多 8 个', '用时 10 分钟']);
    expect(workoutCardMeta(legacy)).toEqual(['3 组', '每组约 3.3 个', '用时 10 分钟']);

    const details = workoutDetailItems(withSets);
    expect(details).toContainEqual({ label: '每组次数', value: '8 / 7 个' });
    expect(details).toContainEqual({ label: '单组最多', value: '8 个' });
    expect(details.some((i) => i.label === '当日总量')).toBe(false);
    expect(workoutDetailItems(legacy)).toContainEqual({ label: '每组平均', value: '3.3 个' });

    const sameDay: Workout = { ...base, id: 'w2', sport: 'pullup', reps: 6, sets: 2, repSets: [3, 3] };
    const muscle: Workout = {
      ...base,
      id: 'w3',
      sport: 'pullup',
      reps: 5,
      sets: 2,
      repSets: [3, 2],
      pullupType: 'muscleup',
    };
    const otherDay: Workout = { ...base, id: 'w4', date: '2026-12-28', sport: 'pullup', reps: 20, sets: 4 };
    const all = [withSets, sameDay, muscle, otherDay];
    expect(workoutDetailItems(withSets, [], all)).toContainEqual({ label: '当日总量', value: '21 个' });
    expect(workoutDetailItems(sameDay, [], all)).toContainEqual({ label: '当日总量', value: '21 个' });
    expect(workoutDetailItems(muscle, [], all)).toContainEqual({ label: '当日总量', value: '5 个' });
  });

  test('估算消耗：次数项目无时长时按次数估算，有则按时长计算', () => {
    const base = { id: 'w', date: '2026-12-29', mood: 'good' as const, createdAt: 1 };
    expect(
      estimateCalories({ ...base, sport: 'custom-core01', reps: 20, durationMin: 0 }, [coreSport]),
    ).toBe(12);
    expect(
      estimateCalories({ ...base, sport: 'custom-core01', reps: 20, durationMin: 30 }, [coreSport]),
    ).toBe(195);
    expect(
      estimateCalories({ ...base, sport: 'custom-yoga02', durationMin: 60 }, [yogaSport]),
    ).toBe(325);
    expect(
      estimateCalories({ ...base, sport: 'pullup', reps: 10, durationMin: 0 }),
    ).toBe(6);
  });
});
