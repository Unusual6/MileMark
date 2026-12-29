import { describe, expect, test } from 'vitest';
import { createDemoState } from '../data/demo';
import type { CustomSport, Workout } from '../types';
import { computePersonalBests, computeSportPersonalBest } from './pb';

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

const cyclingSport: CustomSport = {
  id: 'custom-cycle01',
  name: '动态单车',
  icon: 'cycle',
  color: '#F472B6',
  metric: 'distance',
  createdAt: 1000,
};

describe('个人最好成绩（PB）', () => {
  test('示例数据各运动 PB 与记录一致', () => {
    const demo = createDemoState(TODAY);
    const list = computePersonalBests(demo.workouts, demo.profile.customSports);
    expect(list.map((p) => p.sport)).toEqual([
      'swim',
      'ski',
      'pullup',
      'hike',
      'custom-core01',
    ]);
    const byId = new Map(list.map((p) => [p.sport, p]));

    const swim = byId.get('swim')!;
    expect(swim).toMatchObject({ hasRecords: true, sessions: 17 });
    expect(swim.items[0]).toEqual({
      key: 'distance',
      label: '最远距离',
      value: '2,000 米',
      date: '2026-11-11',
    });
    expect(swim.items[1]).toEqual({
      key: 'pace',
      label: '最快配速',
      value: `2'18"/100m`,
      date: '2026-11-11',
    });
    expect(swim.items[2]).toEqual({
      key: 'duration',
      label: '最长时长',
      value: '46 分钟',
      date: '2026-11-11',
    });

    const ski = byId.get('ski')!;
    expect(ski.items.map((i) => [i.label, i.value])).toEqual([
      ['最高速度', '58.6 km/h'],
      ['最远距离', '28.6 km'],
      ['最大落差', '1,380 m'],
    ]);
    expect(ski.items.every((i) => i.date === '2026-12-12')).toBe(true);

    const pullup = byId.get('pullup')!;
    expect(pullup.items.map((i) => [i.label, i.value])).toEqual([
      ['单次最多', '18 个'],
      ['每组最多', '5.3 个'],
      ['双力臂最多', '5 个'],
    ]);
    expect(pullup.items[0].date).toBe('2026-12-14');
    expect(pullup.items[1].date).toBe('2026-10-14');
    expect(pullup.items[2].date).toBe('2026-12-04');

    const hike = byId.get('hike')!;
    expect(hike.items.map((i) => [i.label, i.value])).toEqual([
      ['最远距离', '17.5 km'],
      ['最大爬升', '1,100 m'],
      ['最长时长', '4 小时 45 分'],
    ]);
    expect(hike.items.every((i) => i.date === '2026-11-15')).toBe(true);

    const core = byId.get('custom-core01')!;
    expect(core.items.map((i) => [i.label, i.value])).toEqual([
      ['单次最多', '22 次'],
      ['每组最多', '6 次'],
      ['最长时长', '16 分钟'],
    ]);
    expect(core.items[0].date).toBe('2026-12-13');
    expect(core.items[1].date).toBe('2026-10-18');
  });

  test('无记录的运动保留 PB 占位', () => {
    const list = computePersonalBests([], [coreSport, yogaSport]);
    expect(list).toHaveLength(6);
    for (const pb of list) {
      expect(pb.hasRecords).toBe(false);
      expect(pb.sessions).toBe(0);
      expect(pb.items.length).toBeGreaterThan(0);
      expect(pb.items.every((i) => i.value === '—' && i.date === undefined)).toBe(true);
    }
    const yoga = list.find((p) => p.sport === 'custom-yoga02')!;
    expect(yoga.items).toEqual([{ key: 'duration', label: '最长时长', value: '—' }]);
  });

  test('自定义距离/时长运动与已下线跑步/骑行', () => {
    const workouts: Workout[] = [
      workout({ sport: 'custom-cycle01', date: '2026-12-01', distanceKm: 12, durationMin: 30 }),
      workout({ sport: 'custom-cycle01', date: '2026-12-05', distanceKm: 8, durationMin: 16 }),
      workout({ sport: 'custom-yoga02', date: '2026-12-02', durationMin: 45 }),
      workout({ sport: 'custom-yoga02', date: '2026-12-06', durationMin: 75 }),
      workout({ sport: 'run', date: '2026-12-03', distanceKm: 5, durationMin: 25 }),
      workout({ sport: 'run', date: '2026-12-07', distanceKm: 10, durationMin: 60 }),
      workout({ sport: 'cycle', date: '2026-12-04', distanceKm: 20, durationMin: 60, elevation: 300 }),
      workout({ sport: 'cycle', date: '2026-12-08', distanceKm: 15, durationMin: 45, elevation: 600 }),
    ];
    const customSports = [coreSport, yogaSport, cyclingSport];
    const list = computePersonalBests(workouts, customSports, [
      'custom-cycle01',
      'custom-yoga02',
      'run',
      'cycle',
    ]);
    const byId = new Map(list.map((p) => [p.sport, p]));

    expect(byId.get('custom-cycle01')!.items.map((i) => i.value)).toEqual([
      '12 km',
      '30 km/h',
      '30 分钟',
    ]);
    expect(byId.get('custom-yoga02')!.items.map((i) => i.value)).toEqual(['1 小时 15 分']);
    expect(byId.get('run')!.items.map((i) => i.value)).toEqual(['10 km', `5'00"/km`, '1 小时']);
    expect(byId.get('cycle')!.items.map((i) => i.value)).toEqual(['20 km', '600 m', '1 小时']);
  });

  test('双力臂与普通引体分开统计，平手取更早日期', () => {
    const workouts: Workout[] = [
      workout({ sport: 'pullup', date: '2026-12-10', reps: 12, sets: 3, durationMin: 10 }),
      workout({ sport: 'pullup', date: '2026-12-02', reps: 12, sets: 4, durationMin: 12 }),
      workout({
        sport: 'pullup',
        date: '2026-12-06',
        reps: 4,
        sets: 2,
        durationMin: 8,
        pullupType: 'muscleup',
      }),
      workout({
        sport: 'pullup',
        date: '2026-12-08',
        reps: 6,
        sets: 2,
        durationMin: 8,
        pullupType: 'muscleup',
      }),
    ];
    const pb = computeSportPersonalBest('pullup', workouts);
    expect(pb.hasRecords).toBe(true);
    expect(pb.sessions).toBe(4);
    const [maxReps, maxSet, muscleUp] = pb.items;
    // 同为 12 个时取更早的 12-02
    expect(maxReps).toEqual({
      key: 'maxReps',
      label: '单次最多',
      value: '12 个',
      date: '2026-12-02',
    });
    expect(maxSet.value).toBe('4 个');
    expect(maxSet.date).toBe('2026-12-10');
    expect(muscleUp).toEqual({
      key: 'muscleUp',
      label: '双力臂最多',
      value: '6 个',
      date: '2026-12-08',
    });
  });

  test('只有双力臂记录时普通引体 PB 为占位', () => {
    const workouts: Workout[] = [
      workout({
        sport: 'pullup',
        date: '2026-12-06',
        reps: 3,
        sets: 2,
        durationMin: 8,
        pullupType: 'muscleup',
      }),
    ];
    const pb = computeSportPersonalBest('pullup', workouts);
    expect(pb.items[0].value).toBe('—');
    expect(pb.items[1].value).toBe('—');
    expect(pb.items[2].value).toBe('3 个');
  });
});
