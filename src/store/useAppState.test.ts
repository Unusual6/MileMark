import { beforeEach, describe, expect, test } from 'vitest';
import { todayKey } from '../lib/date';
import { actions, getAppState, normalizeSyncedSnapshot } from './useAppState';

interface Snapshot {
  profile: { nickname: string; weeklyGoal: number; onboarded: boolean; isDemo: boolean };
  workouts: Array<{ id: string; sport: string; distanceKm?: number; date: string }>;
}

function snapshot(): Snapshot {
  return JSON.parse(actions.exportJSON()) as Snapshot;
}

beforeEach(() => {
  actions.completeOnboarding({ nickname: '测试者', weeklyGoal: 4, focusSports: ['run'] });
});

describe('全局状态 actions', () => {
  test('完成引导后清空数据并保存资料', () => {
    const s = snapshot();
    expect(s.profile.nickname).toBe('测试者');
    expect(s.profile.onboarded).toBe(true);
    expect(s.profile.weeklyGoal).toBe(4);
    expect(s.workouts).toEqual([]);
  });

  test('首次打卡返回新解锁徽章', () => {
    const res = actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    expect(res.workout.id).toBeTruthy();
    expect(res.newBadges.map((b) => b.id)).toEqual(['first-step', 'run-5k']);
    expect(snapshot().workouts).toHaveLength(1);
  });

  test('编辑记录会补发新达成的里程碑', () => {
    const first = actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    const res = actions.updateWorkout(first.workout.id, {
      sport: 'run',
      date: todayKey(),
      distanceKm: 21.1,
      durationMin: 115,
      mood: 'push',
    });
    expect(res.workout?.distanceKm).toBe(21.1);
    expect(res.newBadges.map((b) => b.id)).toEqual(['run-10k', 'run-half']);
    expect(snapshot().workouts[0].distanceKm).toBe(21.1);
  });

  test('删除记录', () => {
    const { workout } = actions.addWorkout({
      sport: 'pullup',
      date: todayKey(),
      reps: 12,
      sets: 3,
      durationMin: 15,
      mood: 'good',
    });
    expect(actions.deleteWorkout(workout.id)?.id).toBe(workout.id);
    expect(actions.deleteWorkout(workout.id)).toBeNull();
    expect(snapshot().workouts).toHaveLength(0);
  });

  test('导出后导入可以恢复记录', () => {
    actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    const exported = JSON.parse(actions.exportJSON());
    actions.clearWorkouts();
    expect(snapshot().workouts).toHaveLength(0);

    const res = actions.importJSON(exported);
    expect(res).toEqual({ ok: true, imported: 1, skipped: 0 });
    const s = snapshot();
    expect(s.workouts).toHaveLength(1);
    expect(s.profile.nickname).toBe('测试者');
    expect(s.profile.isDemo).toBe(false);
  });

  test('导入非法内容会返回错误', () => {
    expect(actions.importJSON(null).ok).toBe(false);
    expect(actions.importJSON({ foo: 1 }).ok).toBe(false);
    const bad = actions.importJSON({ workouts: [{ sport: 'run', date: '2999-01-01', distanceKm: 5 }] });
    expect(bad.ok).toBe(false);
  });

  test('导入时跳过未来日期与缺字段数据', () => {
    const today = todayKey();
    const res = actions.importJSON({
      workouts: [
        { id: 'a', sport: 'run', date: today, distanceKm: 6, durationMin: 30, mood: 'good' },
        { id: 'b', sport: 'run', date: '2999-01-01', distanceKm: 6, durationMin: 30 },
        { id: 'c', sport: 'unknown', date: today, distanceKm: 6, durationMin: 30 },
        { id: 'd', sport: 'pullup', date: today, reps: 0, durationMin: 10 },
      ],
    });
    expect(res).toEqual({ ok: true, imported: 1, skipped: 3 });
  });

  test('载入示例数据与清空', () => {
    actions.loadDemo();
    let s = snapshot();
    expect(s.workouts).toHaveLength(67);
    expect(s.profile.isDemo).toBe(true);

    actions.clearWorkouts();
    s = snapshot();
    expect(s.workouts).toHaveLength(0);
    expect(s.profile.isDemo).toBe(false);
    expect(s.profile.onboarded).toBe(true);
  });

  test('更新资料并限制周目标范围', () => {
    actions.updateProfile({ nickname: '   ', weeklyGoal: 99 });
    let s = snapshot();
    expect(s.profile.nickname).toBe('测试者');
    expect(s.profile.weeklyGoal).toBe(7);
    actions.updateProfile({ nickname: '新名字', weeklyGoal: 0 });
    s = snapshot();
    expect(s.profile.nickname).toBe('新名字');
    expect(s.profile.weeklyGoal).toBe(1);
  });
});

describe('云同步元数据', () => {
  test('新增与编辑记录写入 updatedAt，资料改动推进 profileUpdatedAt', () => {
    const before = getAppState().profileUpdatedAt;
    const { workout } = actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    expect(workout.updatedAt).toBe(workout.createdAt);
    expect(getAppState().workouts[0].updatedAt).toBe(workout.createdAt);

    const edited = actions.updateWorkout(workout.id, {
      sport: 'run',
      date: todayKey(),
      distanceKm: 8,
      durationMin: 45,
      mood: 'push',
    });
    expect(edited.workout?.updatedAt).toBeGreaterThanOrEqual(workout.createdAt as number);

    actions.updateProfile({ nickname: '同步者' });
    expect(getAppState().profileUpdatedAt).toBeGreaterThanOrEqual(before);
  });

  test('删除记录写入墓碑并随导出保存', () => {
    const { workout } = actions.addWorkout({
      sport: 'pullup',
      date: todayKey(),
      reps: 10,
      durationMin: 10,
      mood: 'good',
    });
    actions.deleteWorkout(workout.id);
    const exported = JSON.parse(actions.exportJSON()) as {
      deletions: Record<string, number>;
      profileUpdatedAt: number;
    };
    expect(exported.deletions[workout.id]).toBeGreaterThan(0);
    expect(exported.profileUpdatedAt).toBeGreaterThan(0);
  });

  test('清空与载入示例会为被替换的记录写入墓碑', () => {
    const first = actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 3,
      durationMin: 20,
      mood: 'good',
    });
    actions.clearWorkouts();
    expect(getAppState().deletions[first.workout.id]).toBeGreaterThan(0);

    actions.loadDemo();
    const demoIds = new Set(getAppState().workouts.map((w) => w.id));
    expect(demoIds.size).toBeGreaterThan(0);
  });
});

describe('normalizeSyncedSnapshot', () => {
  test('规范化云端快照并保留未来日期记录', () => {
    const snapshot = normalizeSyncedSnapshot({
      profile: { nickname: '云端', weeklyGoal: 5, joinedAt: 1000 },
      profileUpdatedAt: 2000,
      workouts: [
        {
          id: 'future',
          sport: 'run',
          date: '2999-01-01',
          distanceKm: 5,
          durationMin: 30,
          createdAt: 100,
          updatedAt: 150,
        },
        { id: 'bad', sport: 'unknown', date: '2026-01-01' },
      ],
      deletions: { gone: 300, bad: -1 },
    });
    expect(snapshot).not.toBeNull();
    expect(snapshot?.profile.nickname).toBe('云端');
    expect(snapshot?.profileUpdatedAt).toBe(2000);
    expect(snapshot?.workouts).toHaveLength(1);
    expect(snapshot?.workouts[0].updatedAt).toBe(150);
    expect(snapshot?.deletions).toEqual({ gone: 300 });
  });

  test('非法输入返回 null，缺失 profileUpdatedAt 回退 joinedAt', () => {
    expect(normalizeSyncedSnapshot(null)).toBeNull();
    expect(normalizeSyncedSnapshot({ profile: {} })).toBeNull();
    const snapshot = normalizeSyncedSnapshot({ profile: { joinedAt: 500 }, workouts: [] });
    expect(snapshot?.profileUpdatedAt).toBe(500);
    expect(snapshot?.deletions).toEqual({});
  });
});
