import { beforeEach, describe, expect, test, vi } from 'vitest';
import { todayKey } from '../lib/date';
import { actions, getAppState, normalizeSyncedSnapshot } from './useAppState';

interface Snapshot {
  profile: {
    nickname: string;
    weeklyGoal: number;
    onboarded: boolean;
    isDemo: boolean;
    sportOrder: string[];
    customSports: Array<{
      id: string;
      name: string;
      icon: string;
      color: string;
      metric: string;
      createdAt: number;
    }>;
  };
  workouts: Array<{
    id: string;
    sport: string;
    distanceKm?: number;
    date: string;
    pullupType?: string;
    reps?: number;
    sets?: number;
    repSets?: number[];
  }>;
  account: {
    provider: string;
    id: number | null;
    login: string;
    name?: string;
    avatarUrl?: string;
    updatedAt: number;
  } | null;
}

function snapshot(): Snapshot {
  return JSON.parse(actions.exportJSON()) as Snapshot;
}

beforeEach(() => {
  actions.updateProfile({ customSports: [] });
  actions.setAccount(null);
  actions.completeOnboarding({ nickname: '测试者', weeklyGoal: 4, focusSports: ['swim'] });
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
      sport: 'swim',
      date: todayKey(),
      distanceKm: 1,
      durationMin: 30,
      mood: 'good',
    });
    expect(res.workout.id).toBeTruthy();
    expect(res.newBadges.map((b) => b.id)).toEqual(['first-step', 'swim-first', 'swim-1k']);
    expect(snapshot().workouts).toHaveLength(1);
  });

  test('编辑记录会补发新达成的里程碑', () => {
    const first = actions.addWorkout({
      sport: 'swim',
      date: todayKey(),
      distanceKm: 0.5,
      durationMin: 25,
      mood: 'good',
    });
    expect(first.newBadges.map((b) => b.id)).toEqual(['first-step', 'swim-first']);
    const res = actions.updateWorkout(first.workout.id, {
      sport: 'swim',
      date: todayKey(),
      distanceKm: 2,
      durationMin: 60,
      mood: 'push',
    });
    expect(res.workout?.distanceKm).toBe(2);
    expect(res.newBadges.map((b) => b.id)).toEqual(['swim-1k', 'swim-2k']);
    expect(snapshot().workouts[0].distanceKm).toBe(2);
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
      sport: 'swim',
      date: todayKey(),
      distanceKm: 1,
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
    expect(s.profile.customSports.map((c) => c.name)).toEqual(['核心训练']);
    expect(s.profile.customSports[0].metric).toBe('reps');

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

describe('自定义运动类型', () => {
  test('创建自定义运动并保存到资料', () => {
    const res = actions.addCustomSport({
      name: ' 核心训练 ',
      icon: 'dumbbell',
      color: '#a78bfa',
      metric: 'reps',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.sport.id).toMatch(/^custom-[a-z0-9]{4,24}$/);
    expect(res.sport).toMatchObject({
      name: '核心训练',
      icon: 'dumbbell',
      color: '#A78BFA',
      metric: 'reps',
    });
    const s = snapshot();
    expect(s.profile.customSports.map((c) => c.id)).toEqual([res.sport.id]);
    expect(s.profile.customSports[0].name).toBe('核心训练');

    const { workout, newBadges } = actions.addWorkout({
      sport: res.sport.id,
      date: todayKey(),
      reps: 12,
      sets: 4,
      durationMin: 10,
      mood: 'good',
    });
    expect(workout.sport).toBe(res.sport.id);
    expect(newBadges.map((b) => b.id)).toContain('first-step');
  });

  test('名称校验：非空、截断 8 字、不可与预设或已有自定义重名', () => {
    expect(
      actions.addCustomSport({ name: '   ', icon: 'activity', color: '#A78BFA', metric: 'duration' }),
    ).toEqual({ ok: false, error: '请填写运动名称' });
    expect(
      actions.addCustomSport({ name: '游泳', icon: 'swim', color: '#38C6F4', metric: 'distance' }),
    ).toEqual({ ok: false, error: '已有名为「游泳」的运动' });

    // 已下线的旧类型名称（跑步/骑行）允许复用
    const legacyName = actions.addCustomSport({
      name: '跑步',
      icon: 'run',
      color: '#FF7A5C',
      metric: 'distance',
    });
    expect(legacyName.ok).toBe(true);
    const dup = actions.addCustomSport({
      name: '跑步',
      icon: 'run',
      color: '#FF7A5C',
      metric: 'distance',
    });
    expect(dup).toEqual({ ok: false, error: '已有名为「跑步」的运动' });

    const long = actions.addCustomSport({
      name: '一二三四五六七八九十',
      icon: 'activity',
      color: '#4ADE80',
      metric: 'duration',
    });
    expect(long.ok).toBe(true);
    if (long.ok) expect(long.sport.name).toBe('一二三四五六七八');
  });

  test('最多创建 12 个自定义运动', () => {
    for (let i = 0; i < 12; i += 1) {
      const res = actions.addCustomSport({
        name: `项目${i}`,
        icon: 'activity',
        color: '#A78BFA',
        metric: 'duration',
      });
      expect(res.ok).toBe(true);
    }
    const over = actions.addCustomSport({
      name: '第十三个',
      icon: 'activity',
      color: '#A78BFA',
      metric: 'duration',
    });
    expect(over).toEqual({ ok: false, error: '最多创建 12 个自定义运动' });
  });

  test('有训练记录的类型不可删除，移除后从常练项目中清除', () => {
    const created = actions.addCustomSport({
      name: '核心训练',
      icon: 'dumbbell',
      color: '#A78BFA',
      metric: 'reps',
    });
    if (!created.ok) throw new Error('create failed');
    actions.updateProfile({ focusSports: ['swim', created.sport.id] });
    const { workout } = actions.addWorkout({
      sport: created.sport.id,
      date: todayKey(),
      reps: 10,
      sets: 3,
      durationMin: 8,
      mood: 'good',
    });
    const blocked = actions.removeCustomSport(created.sport.id);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error).toContain('1 条训练记录');
    expect(snapshot().profile.customSports).toHaveLength(1);

    expect(actions.removeCustomSport('custom-unknown')).toEqual({
      ok: false,
      error: '未找到该自定义运动',
    });
    actions.deleteWorkout(workout.id);
    const before = getAppState().profileUpdatedAt;
    expect(actions.removeCustomSport(created.sport.id)).toEqual({ ok: true });
    expect(snapshot().profile.customSports).toEqual([]);
    expect(getAppState().profile.focusSports).not.toContain(created.sport.id);
    expect(getAppState().profileUpdatedAt).toBeGreaterThanOrEqual(before);
  });

  test('导出导入保留自定义运动与账号', () => {
    const created = actions.addCustomSport({
      name: '核心训练',
      icon: 'dumbbell',
      color: '#A78BFA',
      metric: 'reps',
    });
    if (!created.ok) throw new Error('create failed');
    actions.addWorkout({
      sport: created.sport.id,
      date: todayKey(),
      reps: 12,
      sets: 4,
      durationMin: 10,
      mood: 'good',
    });
    actions.setAccount({
      provider: 'github',
      id: 42,
      login: 'octocat',
      avatarUrl: 'https://img.example/a.png',
      updatedAt: 777,
    });
    const exported = JSON.parse(actions.exportJSON());
    actions.clearWorkouts();
    actions.updateProfile({ customSports: [] });
    actions.setAccount(null);

    expect(actions.importJSON(exported)).toEqual({ ok: true, imported: 1, skipped: 0 });
    const s = snapshot();
    expect(s.profile.customSports.map((c) => c.id)).toEqual([created.sport.id]);
    expect(s.workouts[0].sport).toBe(created.sport.id);
    expect(s.account).toMatchObject({
      provider: 'github',
      id: 42,
      login: 'octocat',
      avatarUrl: 'https://img.example/a.png',
    });
  });
});

describe('运动排序与双力臂', () => {
  test('setSportOrder 校验去重、补全其余运动，同值不写入', () => {
    const created = actions.addCustomSport({
      name: '核心训练',
      icon: 'dumbbell',
      color: '#A78BFA',
      metric: 'reps',
    });
    if (!created.ok) throw new Error('create failed');
    const customId = created.sport.id;

    actions.setSportOrder(['pullup', 'custom-invalid', 'pullup', 'run', customId]);
    const expected = ['pullup', customId, 'swim', 'ski', 'hike'];
    expect(snapshot().profile.sportOrder).toEqual(expected);

    const before = getAppState().profileUpdatedAt;
    const spy = vi.spyOn(Date, 'now').mockReturnValue(before + 5000);
    actions.setSportOrder(expected);
    spy.mockRestore();
    expect(getAppState().profileUpdatedAt).toBe(before);

    // 再次调整会推进 profileUpdatedAt
    actions.setSportOrder(['hike', 'pullup', customId]);
    expect(snapshot().profile.sportOrder).toEqual(['hike', 'pullup', customId, 'swim', 'ski']);
    expect(getAppState().profileUpdatedAt).toBeGreaterThanOrEqual(before);
  });

  test('排序随导出导入保留，重新引导重置，删除自定义运动时同步移除', () => {
    const created = actions.addCustomSport({
      name: '核心训练',
      icon: 'dumbbell',
      color: '#A78BFA',
      metric: 'reps',
    });
    if (!created.ok) throw new Error('create failed');
    const customId = created.sport.id;
    actions.setSportOrder(['pullup', customId]);
    expect(snapshot().profile.sportOrder).toEqual(['pullup', customId, 'swim', 'ski', 'hike']);

    const exported = JSON.parse(actions.exportJSON());
    actions.setSportOrder([]);
    expect(actions.importJSON(exported)).toEqual({ ok: true, imported: 0, skipped: 0 });
    expect(snapshot().profile.sportOrder).toEqual(['pullup', customId, 'swim', 'ski', 'hike']);

    expect(actions.removeCustomSport(customId)).toEqual({ ok: true });
    expect(snapshot().profile.sportOrder).toEqual(['pullup', 'swim', 'ski', 'hike']);

    actions.setSportOrder(['pullup']);
    actions.completeOnboarding({ nickname: '测试者', weeklyGoal: 4, focusSports: ['swim'] });
    expect(snapshot().profile.sportOrder).toEqual([]);
  });

  test('引体每组明细随导出导入保留，并自动派生总次数与组数', () => {
    const res = actions.addWorkout({
      sport: 'pullup',
      date: todayKey(),
      reps: 10,
      sets: 2,
      repSets: [6, 4],
      durationMin: 12,
      mood: 'push',
    });
    expect(res.workout.repSets).toEqual([6, 4]);
    expect(snapshot().workouts[0].repSets).toEqual([6, 4]);

    const exported = JSON.parse(actions.exportJSON());
    actions.clearWorkouts();
    // 导入时忽略非法明细项，并由明细重新派生 reps/sets
    exported.workouts[0].repSets = [6, 4, 0, 'bad'];
    exported.workouts[0].reps = 999;
    exported.workouts[0].sets = 9;
    expect(actions.importJSON(exported)).toEqual({ ok: true, imported: 1, skipped: 0 });
    expect(snapshot().workouts[0].repSets).toEqual([6, 4]);
    expect(snapshot().workouts[0].reps).toBe(10);
    expect(snapshot().workouts[0].sets).toBe(2);
  });

  test('双力臂记录写入 pullupType 并随导出导入保留', () => {
    const res = actions.addWorkout({
      sport: 'pullup',
      date: todayKey(),
      reps: 5,
      sets: 2,
      durationMin: 12,
      mood: 'push',
      pullupType: 'muscleup',
    });
    expect(res.workout.pullupType).toBe('muscleup');
    expect(snapshot().workouts[0].pullupType).toBe('muscleup');

    const exported = JSON.parse(actions.exportJSON());
    actions.clearWorkouts();
    expect(actions.importJSON(exported)).toEqual({ ok: true, imported: 1, skipped: 0 });
    expect(snapshot().workouts[0].pullupType).toBe('muscleup');
  });
});

describe('账号信息（用户 ID 与头像）', () => {
  test('setAccount 保存、清空并随导出导入', () => {
    const account = {
      provider: 'github' as const,
      id: 583231,
      login: 'octocat',
      name: 'The Octocat',
      avatarUrl: 'https://avatars.githubusercontent.com/u/583231',
      updatedAt: 1234,
    };
    actions.setAccount(account);
    expect(getAppState().account).toEqual(account);
    expect(snapshot().account).toEqual(account);

    const exported = JSON.parse(actions.exportJSON());
    expect(exported.account).toEqual(account);
    actions.setAccount(null);
    expect(snapshot().account).toBeNull();
    expect(actions.importJSON(exported)).toEqual({ ok: true, imported: 0, skipped: 0 });
    expect(getAppState().account).toEqual(account);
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
    expect(snapshot?.profile.customSports).toEqual([]);
    expect(snapshot?.profileUpdatedAt).toBe(2000);
    expect(snapshot?.workouts).toHaveLength(1);
    expect(snapshot?.workouts[0].updatedAt).toBe(150);
    expect(snapshot?.deletions).toEqual({ gone: 300 });
    expect(snapshot?.account).toBeNull();
  });

  test('规范化自定义运动与账号信息', () => {
    const snapshot = normalizeSyncedSnapshot({
      profile: {
        nickname: '云端',
        weeklyGoal: 5,
        joinedAt: 1000,
        customSports: [
          {
            id: 'custom-core01',
            name: '核心训练',
            icon: 'dumbbell',
            color: '#a78bfa',
            metric: 'reps',
            createdAt: 500,
          },
          { id: 'bad-id', name: '无效', icon: 'dumbbell', color: '#A78BFA', metric: 'reps', createdAt: 500 },
          { id: 'custom-yoga02', name: '拉伸', icon: 'unknown', color: 'red', metric: 'weird', createdAt: 0 },
          { id: 'custom-core01', name: '重复 ID', icon: 'dumbbell', color: '#A78BFA', metric: 'reps', createdAt: 500 },
        ],
      },
      profileUpdatedAt: 2000,
      workouts: [
        {
          id: 'c1',
          sport: 'custom-core01',
          date: '2026-12-01',
          reps: 12,
          sets: 4,
          durationMin: 10,
          mood: 'good',
          createdAt: 100,
        },
        { id: 'c2', sport: 'custom-core01', date: '2026-12-02', reps: 0, durationMin: 0, createdAt: 100 },
        { id: 'u1', sport: 'custom-missing', date: '2026-12-03', durationMin: 20, mood: 'good', createdAt: 100 },
      ],
      deletions: {},
      account: {
        provider: 'github',
        id: 42,
        login: ' octocat ',
        avatarUrl: 'https://img.example/a.png',
        updatedAt: 999,
      },
    });
    expect(snapshot).not.toBeNull();
    const customs = snapshot!.profile.customSports;
    expect(customs).toHaveLength(2);
    expect(customs[0]).toEqual({
      id: 'custom-core01',
      name: '核心训练',
      icon: 'dumbbell',
      color: '#A78BFA',
      metric: 'reps',
      createdAt: 500,
    });
    expect(customs[1]).toMatchObject({
      id: 'custom-yoga02',
      name: '拉伸',
      icon: 'activity',
      color: '#A78BFA',
      metric: 'duration',
    });
    expect(customs[1].createdAt).toBeGreaterThan(0);

    // 按自定义定义校验记录：核心训练为次数记录，reps=0 的无效；定义缺失时保留通用有效记录
    expect(snapshot!.workouts.map((w) => w.id)).toEqual(['c1', 'u1']);
    expect(snapshot!.account).toEqual({
      provider: 'github',
      id: 42,
      login: 'octocat',
      avatarUrl: 'https://img.example/a.png',
      updatedAt: 999,
    });
  });

  test('云端排序与双力臂动作类型会被规范化', () => {
    const snapshot = normalizeSyncedSnapshot({
      profile: {
        nickname: '云端',
        weeklyGoal: 5,
        joinedAt: 1000,
        sportOrder: ['hike', 'pullup', 'bogus', 'hike', 'custom-core01'],
        customSports: [
          {
            id: 'custom-core01',
            name: '核心训练',
            icon: 'dumbbell',
            color: '#A78BFA',
            metric: 'reps',
            createdAt: 500,
          },
        ],
      },
      profileUpdatedAt: 2000,
      workouts: [
        {
          id: 'p1',
          sport: 'pullup',
          date: '2026-12-01',
          reps: 5,
          sets: 2,
          durationMin: 10,
          mood: 'good',
          pullupType: 'muscleup',
          createdAt: 100,
        },
        {
          id: 'p2',
          sport: 'pullup',
          date: '2026-12-02',
          reps: 10,
          sets: 3,
          durationMin: 10,
          mood: 'good',
          pullupType: 'bogus',
          createdAt: 100,
        },
        {
          id: 's1',
          sport: 'swim',
          date: '2026-12-03',
          distanceKm: 1,
          durationMin: 30,
          mood: 'good',
          pullupType: 'muscleup',
          createdAt: 100,
        },
      ],
    });
    expect(snapshot).not.toBeNull();
    expect(snapshot!.profile.sportOrder).toEqual(['hike', 'pullup', 'custom-core01']);
    const byId = new Map(snapshot!.workouts.map((w) => [w.id, w]));
    expect(byId.get('p1')?.pullupType).toBe('muscleup');
    expect(byId.get('p2')).not.toHaveProperty('pullupType');
    expect(byId.get('s1')).not.toHaveProperty('pullupType');
  });

  test('引体每组明细会被规范化并派生总次数与组数', () => {
    const snapshot = normalizeSyncedSnapshot({
      profile: { joinedAt: 1 },
      profileUpdatedAt: 1000,
      workouts: [
        {
          id: 'p1',
          sport: 'pullup',
          date: '2026-12-01',
          reps: 999,
          sets: 9,
          repSets: [6, 4, 0, -1, 'bad', 2.4, 3000],
          durationMin: 10,
          mood: 'good',
          createdAt: 100,
        },
        {
          id: 'p2',
          sport: 'pullup',
          date: '2026-12-02',
          reps: 12,
          sets: 3,
          repSets: ['bad', 0],
          durationMin: 10,
          mood: 'good',
          createdAt: 100,
        },
        {
          id: 'c1',
          sport: 'custom-core01',
          date: '2026-12-03',
          reps: 10,
          sets: 2,
          repSets: [5, 5],
          durationMin: 10,
          mood: 'good',
          createdAt: 100,
        },
      ],
      deletions: {},
    });
    expect(snapshot).not.toBeNull();
    const byId = new Map(snapshot!.workouts.map((w) => [w.id, w]));
    // 非正/非法项被忽略，单组上限 2000，总次数与组数由明细派生
    expect(byId.get('p1')?.repSets).toEqual([6, 4, 2, 2000]);
    expect(byId.get('p1')?.reps).toBe(2012);
    expect(byId.get('p1')?.sets).toBe(4);
    // 明细全部非法时回退到 reps/sets
    expect(byId.get('p2')).not.toHaveProperty('repSets');
    expect(byId.get('p2')?.reps).toBe(12);
    expect(byId.get('p2')?.sets).toBe(3);
    // 非引体运动不保留每组明细
    expect(byId.get('c1')).not.toHaveProperty('repSets');
    expect(byId.get('c1')?.reps).toBe(10);
    expect(byId.get('c1')?.sets).toBe(2);
  });

  test('非 https 头像与非法账号信息会被丢弃', () => {
    const snapshot = normalizeSyncedSnapshot({
      profile: { joinedAt: 1 },
      workouts: [],
      account: {
        provider: 'github',
        id: 'abc',
        login: 'octocat',
        avatarUrl: 'http://img.example/a.png',
        updatedAt: 50,
      },
    });
    expect(snapshot?.account).toEqual({
      provider: 'github',
      id: null,
      login: 'octocat',
      updatedAt: 50,
    });
    expect(snapshot?.account).not.toHaveProperty('avatarUrl');

    const invalid = normalizeSyncedSnapshot({
      profile: { joinedAt: 1 },
      workouts: [],
      account: { provider: 'gitlab', login: 'octocat' },
    });
    expect(invalid?.account).toBeNull();
  });

  test('非法输入返回 null，缺失 profileUpdatedAt 回退 joinedAt', () => {
    expect(normalizeSyncedSnapshot(null)).toBeNull();
    expect(normalizeSyncedSnapshot({ profile: {} })).toBeNull();
    const snapshot = normalizeSyncedSnapshot({ profile: { joinedAt: 500 }, workouts: [] });
    expect(snapshot?.profileUpdatedAt).toBe(500);
    expect(snapshot?.deletions).toEqual({});
  });
});
