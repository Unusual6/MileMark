import type { AccountInfo, Profile, Workout } from '../types';

/** 参与云同步合并的完整数据快照 */
export interface SyncState {
  profile: Profile;
  profileUpdatedAt: number;
  workouts: Workout[];
  deletions: Record<string, number>;
  /** GitHub 账号信息（ID、头像等） */
  account?: AccountInfo | null;
}

/** 云端文件（GitHub 私有仓库中的 JSON）结构 */
export interface CloudEnvelope extends SyncState {
  app: 'MileMark';
  schema: 1;
  savedAt: number;
}

export function workoutStamp(workout: Workout): number {
  return typeof workout.updatedAt === 'number' && Number.isFinite(workout.updatedAt)
    ? workout.updatedAt
    : workout.createdAt;
}

function validDeletions(raw: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, at] of Object.entries(raw ?? {})) {
    if (!id || typeof at !== 'number' || !Number.isFinite(at) || at <= 0) continue;
    out[id] = at;
  }
  return out;
}

function pickAccount(
  local: AccountInfo | null | undefined,
  remote: AccountInfo | null | undefined,
): AccountInfo | null {
  const a = local ?? null;
  const b = remote ?? null;
  if (!a) return b;
  if (!b) return a;
  return (b.updatedAt ?? 0) > (a.updatedAt ?? 0) ? b : a;
}

/**
 * 合并本机与云端数据：
 * - 记录按 id 取 updatedAt 更新的一方（相同时间保留本机）
 * - 删除墓碑取较晚时间，晚于记录最后修改时间时删除生效
 * - 资料按 profileUpdatedAt 取较新一方（相同时间保留本机）
 * - 账号信息（ID/头像）取最近刷新的一方
 */
export function mergeSyncStates(local: SyncState, remote: SyncState): SyncState {
  const localDeletions = validDeletions(local.deletions);
  const remoteDeletions = validDeletions(remote.deletions);
  const deletions: Record<string, number> = {};
  for (const source of [remoteDeletions, localDeletions]) {
    for (const [id, at] of Object.entries(source)) {
      deletions[id] = Math.max(deletions[id] ?? 0, at);
    }
  }

  const byId = new Map<string, Workout>();
  for (const workout of [...remote.workouts, ...local.workouts]) {
    const prev = byId.get(workout.id);
    if (!prev || workoutStamp(workout) >= workoutStamp(prev)) byId.set(workout.id, workout);
  }

  const workouts = [...byId.values()]
    .filter((workout) => {
      const deletedAt = deletions[workout.id];
      return deletedAt === undefined || deletedAt < workoutStamp(workout);
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.createdAt - b.createdAt || a.id.localeCompare(b.id),
    );

  const localNewer = local.profileUpdatedAt >= remote.profileUpdatedAt;
  return {
    profile: localNewer ? local.profile : remote.profile,
    profileUpdatedAt: localNewer ? local.profileUpdatedAt : remote.profileUpdatedAt,
    workouts,
    deletions,
    account: pickAccount(local.account, remote.account),
  };
}

function canonicalWorkout(workout: Workout): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: workout.id,
    sport: workout.sport,
    date: workout.date,
    durationMin: workout.durationMin,
  };
  if (workout.distanceKm !== undefined) out.distanceKm = workout.distanceKm;
  if (workout.sets !== undefined) out.sets = workout.sets;
  if (workout.reps !== undefined) out.reps = workout.reps;
  if (workout.repSets !== undefined) out.repSets = [...workout.repSets];
  if (workout.stroke !== undefined) out.stroke = workout.stroke;
  if (workout.pullupType !== undefined) out.pullupType = workout.pullupType;
  if (workout.maxSpeed !== undefined) out.maxSpeed = workout.maxSpeed;
  if (workout.drop !== undefined) out.drop = workout.drop;
  if (workout.resort !== undefined) out.resort = workout.resort;
  if (workout.elevation !== undefined) out.elevation = workout.elevation;
  out.mood = workout.mood;
  if (workout.note !== undefined) out.note = workout.note;
  out.createdAt = workout.createdAt;
  if (workout.updatedAt !== undefined) out.updatedAt = workout.updatedAt;
  return out;
}

function canonicalAccount(account: AccountInfo | null | undefined): unknown {
  if (!account) return null;
  return {
    provider: account.provider,
    id: account.id ?? null,
    login: account.login,
    name: account.name ?? null,
    avatarUrl: account.avatarUrl ?? null,
    updatedAt: account.updatedAt ?? 0,
  };
}

function canonicalState(state: SyncState): unknown {
  return {
    profile: {
      nickname: state.profile.nickname,
      weeklyGoal: state.profile.weeklyGoal,
      focusSports: [...state.profile.focusSports],
      sportOrder: [...(state.profile.sportOrder ?? [])],
      customSports: state.profile.customSports.map((c) => ({
        id: c.id,
        name: c.name,
        icon: c.icon,
        color: c.color,
        metric: c.metric,
        createdAt: c.createdAt,
      })),
      joinedAt: state.profile.joinedAt,
      onboarded: state.profile.onboarded,
      isDemo: state.profile.isDemo,
    },
    profileUpdatedAt: state.profileUpdatedAt,
    workouts: [...state.workouts].sort((a, b) => a.id.localeCompare(b.id)).map(canonicalWorkout),
    deletions: Object.keys(state.deletions)
      .sort()
      .map((id) => [id, state.deletions[id]]),
    account: canonicalAccount(state.account),
  };
}

/** 忽略记录顺序与对象键顺序后的深度比较，避免无意义的重复写入 */
export function syncStatesEqual(a: SyncState, b: SyncState): boolean {
  return JSON.stringify(canonicalState(a)) === JSON.stringify(canonicalState(b));
}

export function buildEnvelope(state: SyncState, savedAt = Date.now()): CloudEnvelope {
  return {
    app: 'MileMark',
    schema: 1,
    savedAt,
    profile: state.profile,
    profileUpdatedAt: state.profileUpdatedAt,
    workouts: state.workouts,
    deletions: state.deletions,
    account: state.account ?? null,
  };
}

export function envelopeToJson(envelope: CloudEnvelope): string {
  return JSON.stringify(envelope, null, 2);
}
