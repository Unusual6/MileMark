import { describe, expect, test } from 'vitest';
import { CORE_SPORTS } from '../data/sports';
import type { AccountInfo, Profile, Workout } from '../types';
import {
  buildEnvelope,
  envelopeToJson,
  mergeSyncStates,
  syncStatesEqual,
  workoutStamp,
  type SyncState,
} from './sync';

function profile(patch: Partial<Profile> = {}): Profile {
  return {
    nickname: '运动者',
    weeklyGoal: 4,
    focusSports: [...CORE_SPORTS],
    sportOrder: [],
    customSports: [],
    joinedAt: 1000,
    onboarded: true,
    isDemo: false,
    ...patch,
  };
}

function runWorkout(id: string, patch: Partial<Workout> = {}): Workout {
  return {
    id,
    sport: 'run',
    date: '2026-12-01',
    distanceKm: 5,
    durationMin: 30,
    mood: 'good',
    createdAt: 1000,
    ...patch,
  };
}

function pullupWorkout(id: string, patch: Partial<Workout> = {}): Workout {
  return {
    id,
    sport: 'pullup',
    date: '2026-12-01',
    reps: 10,
    sets: 3,
    durationMin: 10,
    mood: 'good',
    createdAt: 1000,
    ...patch,
  };
}

function state(patch: Partial<SyncState> = {}): SyncState {
  return {
    profile: profile(),
    profileUpdatedAt: 1000,
    workouts: [],
    deletions: {},
    account: null,
    ...patch,
  };
}

function account(patch: Partial<AccountInfo> = {}): AccountInfo {
  return {
    provider: 'github',
    id: 583231,
    login: 'octocat',
    name: 'The Octocat',
    avatarUrl: 'https://img.example/octo.png',
    updatedAt: 100,
    ...patch,
  };
}

describe('workoutStamp', () => {
  test('优先使用 updatedAt，缺失时回退 createdAt', () => {
    expect(workoutStamp(runWorkout('a', { createdAt: 10, updatedAt: 20 }))).toBe(20);
    expect(workoutStamp(runWorkout('a', { createdAt: 10 }))).toBe(10);
  });
});

describe('mergeSyncStates', () => {
  test('合并双方各自新增的记录并按日期排序', () => {
    const local = state({
      workouts: [runWorkout('l1', { date: '2026-12-03' })],
    });
    const remote = state({
      workouts: [runWorkout('r1', { date: '2026-12-01' }), runWorkout('r2', { date: '2026-12-02' })],
    });
    const merged = mergeSyncStates(local, remote);
    expect(merged.workouts.map((w) => w.id)).toEqual(['r1', 'r2', 'l1']);
  });

  test('同一记录以 updatedAt 较新的一方为准，相同时保留本机', () => {
    const local = state({
      workouts: [runWorkout('same', { distanceKm: 5, updatedAt: 200 })],
    });
    const remote = state({
      workouts: [runWorkout('same', { distanceKm: 8, updatedAt: 100 })],
    });
    expect(mergeSyncStates(local, remote).workouts[0].distanceKm).toBe(5);

    remote.workouts = [runWorkout('same', { distanceKm: 8, updatedAt: 300 })];
    expect(mergeSyncStates(local, remote).workouts[0].distanceKm).toBe(8);

    remote.workouts = [runWorkout('same', { distanceKm: 8, updatedAt: 200 })];
    expect(mergeSyncStates(local, remote).workouts[0].distanceKm).toBe(5);
  });

  test('墓碑删除较旧的记录，避免云端旧副本复活', () => {
    const local = state({
      workouts: [],
      deletions: { w1: 500 },
    });
    const remote = state({
      workouts: [runWorkout('w1', { updatedAt: 400 }), runWorkout('w2', { updatedAt: 400 })],
    });
    const merged = mergeSyncStates(local, remote);
    expect(merged.workouts.map((w) => w.id)).toEqual(['w2']);
    expect(merged.deletions.w1).toBe(500);
  });

  test('删除之后又在另一台设备编辑（更新时间更晚）时保留记录', () => {
    const local = state({ deletions: { w1: 500 } });
    const remote = state({ workouts: [runWorkout('w1', { updatedAt: 600, distanceKm: 9 })] });
    const merged = mergeSyncStates(local, remote);
    expect(merged.workouts).toHaveLength(1);
    expect(merged.workouts[0].distanceKm).toBe(9);
  });

  test('双方墓碑取较晚时间并相互传播', () => {
    const local = state({ deletions: { a: 100, b: 300 } });
    const remote = state({ deletions: { b: 200, c: 400 } });
    const merged = mergeSyncStates(local, remote);
    expect(merged.deletions).toEqual({ a: 100, b: 300, c: 400 });
  });

  test('资料按 profileUpdatedAt 取较新方，相同时保留本机', () => {
    const local = state({ profile: profile({ nickname: '本机' }), profileUpdatedAt: 200 });
    const remote = state({ profile: profile({ nickname: '云端' }), profileUpdatedAt: 100 });
    expect(mergeSyncStates(local, remote).profile.nickname).toBe('本机');

    remote.profileUpdatedAt = 300;
    expect(mergeSyncStates(local, remote).profile.nickname).toBe('云端');

    remote.profileUpdatedAt = 200;
    expect(mergeSyncStates(local, remote).profile.nickname).toBe('本机');
  });

  test('资料里的运动排序随 profileUpdatedAt 取较新一方', () => {
    const local = state({
      profile: profile({ sportOrder: ['pullup', 'swim', 'ski', 'hike'] }),
      profileUpdatedAt: 300,
    });
    const remote = state({
      profile: profile({ sportOrder: ['swim', 'ski', 'pullup', 'hike'] }),
      profileUpdatedAt: 200,
    });
    expect(mergeSyncStates(local, remote).profile.sportOrder).toEqual([
      'pullup',
      'swim',
      'ski',
      'hike',
    ]);
    remote.profileUpdatedAt = 400;
    expect(mergeSyncStates(local, remote).profile.sportOrder).toEqual([
      'swim',
      'ski',
      'pullup',
      'hike',
    ]);
  });

  test('合并是幂等且与参数顺序无关（无相同时间戳冲突时）', () => {
    const local = state({
      profile: profile({ nickname: '本机' }),
      profileUpdatedAt: 200,
      workouts: [runWorkout('a', { updatedAt: 200 }), runWorkout('b', { updatedAt: 150 })],
      deletions: { c: 120 },
    });
    const remote = state({
      profile: profile({ nickname: '云端' }),
      profileUpdatedAt: 300,
      workouts: [runWorkout('b', { updatedAt: 180, distanceKm: 7 }), runWorkout('d', { updatedAt: 110 })],
      deletions: { a: 90 },
    });
    const one = mergeSyncStates(local, remote);
    const two = mergeSyncStates(remote, local);
    expect(syncStatesEqual(one, two)).toBe(true);
    expect(syncStatesEqual(mergeSyncStates(one, remote), one)).toBe(true);
    expect(syncStatesEqual(mergeSyncStates(one, local), one)).toBe(true);
  });

  test('忽略无效墓碑项', () => {
    const local = state({ deletions: { bad: 0, nan: Number.NaN } });
    const remote = state({ deletions: { ok: 100 } });
    expect(mergeSyncStates(local, remote).deletions).toEqual({ ok: 100 });
  });

  test('账号信息（ID/头像）按 updatedAt 取较新一方，缺失时保留另一方', () => {
    const local = state({ account: account({ login: 'local', updatedAt: 200 }) });
    const remote = state({ account: account({ login: 'remote', updatedAt: 100 }) });
    expect(mergeSyncStates(local, remote).account?.login).toBe('local');

    remote.account = account({ login: 'remote', avatarUrl: 'https://img.example/new.png', updatedAt: 300 });
    expect(mergeSyncStates(local, remote).account).toMatchObject({
      login: 'remote',
      avatarUrl: 'https://img.example/new.png',
    });

    remote.account = account({ login: 'remote', updatedAt: 200 });
    expect(mergeSyncStates(local, remote).account?.login).toBe('local');

    // 一方没有账号信息时直接采用另一方，避免云端旧数据覆盖本地登录态
    remote.account = null;
    expect(mergeSyncStates(local, remote).account?.login).toBe('local');
    local.account = null;
    remote.account = account({ login: 'remote', updatedAt: 100 });
    expect(mergeSyncStates(local, remote).account?.login).toBe('remote');
  });
});

describe('syncStatesEqual', () => {
  test('忽略记录顺序与对象键顺序', () => {
    const a = state({
      workouts: [runWorkout('a'), runWorkout('b')],
      deletions: { x: 10, y: 20 },
    });
    const b = state({
      workouts: [runWorkout('b'), runWorkout('a')],
      deletions: { y: 20, x: 10 },
    });
    expect(syncStatesEqual(a, b)).toBe(true);
  });

  test('内容变化时判定为不相等', () => {
    const base = state({ workouts: [runWorkout('a')] });
    expect(syncStatesEqual(base, state({ workouts: [runWorkout('a', { distanceKm: 6 })] }))).toBe(
      false,
    );
    expect(syncStatesEqual(base, state({ workouts: [runWorkout('a')], profileUpdatedAt: 2000 }))).toBe(
      false,
    );
    expect(syncStatesEqual(base, state({ workouts: [runWorkout('a')], profile: profile({ weeklyGoal: 5 }) }))).toBe(
      false,
    );
    expect(syncStatesEqual(base, state({ workouts: [runWorkout('a')], deletions: { z: 1 } }))).toBe(
      false,
    );
    expect(
      syncStatesEqual(base, state({ workouts: [runWorkout('a')], account: account() })),
    ).toBe(false);
  });

  test('账号头像或自定义运动变化时判定为不相等', () => {
    const base = state({ account: account() });
    expect(
      syncStatesEqual(base, state({ account: account({ avatarUrl: 'https://img.example/other.png' }) })),
    ).toBe(false);
    expect(
      syncStatesEqual(base, state({ account: account({ id: 42 }) })),
    ).toBe(false);

    const custom = {
      id: 'custom-core01',
      name: '核心训练',
      icon: 'dumbbell' as const,
      color: '#A78BFA',
      metric: 'reps' as const,
      createdAt: 500,
    };
    expect(
      syncStatesEqual(
        state({ profile: profile({ customSports: [custom] }) }),
        state({ profile: profile({ customSports: [] }) }),
      ),
    ).toBe(false);
    expect(
      syncStatesEqual(
        state({ profile: profile({ customSports: [custom] }) }),
        state({ profile: profile({ customSports: [{ ...custom, name: '拉伸' }] }) }),
      ),
    ).toBe(false);
  });

  test('可选字段有无视为不同', () => {
    const withNote = state({ workouts: [runWorkout('a', { note: '轻松跑' })] });
    const withoutNote = state({ workouts: [runWorkout('a')] });
    expect(syncStatesEqual(withNote, withoutNote)).toBe(false);
  });

  test('引体每组明细变化时判定为不相等', () => {
    const withSets = state({
      workouts: [pullupWorkout('p1', { reps: 10, sets: 2, repSets: [6, 4] })],
    });
    const same = state({
      workouts: [pullupWorkout('p1', { reps: 10, sets: 2, repSets: [6, 4] })],
    });
    const different = state({
      workouts: [pullupWorkout('p1', { reps: 10, sets: 2, repSets: [5, 5] })],
    });
    const legacy = state({ workouts: [pullupWorkout('p1', { reps: 10, sets: 2 })] });
    expect(syncStatesEqual(withSets, same)).toBe(true);
    expect(syncStatesEqual(withSets, different)).toBe(false);
    expect(syncStatesEqual(withSets, legacy)).toBe(false);
  });

  test('运动排序与引体动作类型变化时判定为不相等', () => {
    const base = state({ profile: profile({ sportOrder: ['pullup', 'swim', 'ski', 'hike'] }) });
    expect(
      syncStatesEqual(
        base,
        state({ profile: profile({ sportOrder: ['swim', 'pullup', 'ski', 'hike'] }) }),
      ),
    ).toBe(false);
    expect(syncStatesEqual(base, state({ profile: profile({ sportOrder: [] }) }))).toBe(false);
    expect(
      syncStatesEqual(
        base,
        state({ profile: profile({ sportOrder: ['pullup', 'swim', 'ski', 'hike'] }) }),
      ),
    ).toBe(true);

    const normal = state({ workouts: [pullupWorkout('p1')] });
    const muscleup = state({ workouts: [pullupWorkout('p1', { pullupType: 'muscleup' })] });
    expect(syncStatesEqual(normal, muscleup)).toBe(false);
    expect(syncStatesEqual(normal, state({ workouts: [pullupWorkout('p1', { pullupType: 'pullup' })] }))).toBe(
      false,
    );
    expect(
      syncStatesEqual(muscleup, state({ workouts: [pullupWorkout('p1', { pullupType: 'muscleup' })] })),
    ).toBe(true);
  });
});

describe('buildEnvelope', () => {
  test('生成带应用标识与保存时间的云文件 JSON', () => {
    const src = state({ workouts: [runWorkout('a', { updatedAt: 500 })] });
    const envelope = buildEnvelope(src, 123456);
    expect(envelope).toMatchObject({
      app: 'MileMark',
      schema: 1,
      savedAt: 123456,
      profileUpdatedAt: 1000,
    });
    const parsed = JSON.parse(envelopeToJson(envelope)) as Record<string, unknown>;
    expect(parsed.app).toBe('MileMark');
    expect(parsed.schema).toBe(1);
    expect(Array.isArray(parsed.workouts)).toBe(true);
    expect(envelope.account).toBeNull();
  });

  test('账号信息随云文件一同保存', () => {
    const src = state({ account: account({ updatedAt: 777 }) });
    const envelope = buildEnvelope(src, 123456);
    expect(envelope.account).toEqual(account({ updatedAt: 777 }));
    const parsed = JSON.parse(envelopeToJson(envelope)) as { account?: { login?: string } };
    expect(parsed.account?.login).toBe('octocat');
  });
});
