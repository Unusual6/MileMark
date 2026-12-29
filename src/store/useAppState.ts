import { useSyncExternalStore } from 'react';
import { evaluateBadges, type BadgeStatus } from '../data/badges';
import { createDemoState } from '../data/demo';
import { CORE_SPORTS, MOODS, SPORT_IDS } from '../data/sports';
import { isValidKey, todayKey } from '../lib/date';
import { computeStats } from '../lib/stats';
import type { SyncState } from '../lib/sync';
import {
  SWIM_STROKES,
  type AppState,
  type MoodId,
  type Profile,
  type SportId,
  type SwimStroke,
  type Workout,
} from '../types';

const STORAGE_KEY = 'milemark-state-v1';
const STATE_VERSION = 1;
const VALID_SPORTS = new Set<string>(SPORT_IDS);
const VALID_MOODS = new Set<string>(MOODS.map((m) => m.id));
const VALID_STROKES = new Set<string>(SWIM_STROKES);

function defaultState(): AppState {
  return {
    version: STATE_VERSION,
    profile: {
      nickname: '运动者',
      weeklyGoal: 4,
      focusSports: [...CORE_SPORTS],
      joinedAt: Date.now(),
      onboarded: false,
      isDemo: false,
    },
    workouts: [],
    profileUpdatedAt: 0,
    deletions: {},
  };
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function finiteNonNeg(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return undefined;
  return v;
}

function sanitizeWorkout(raw: unknown): Workout | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const sport = r.sport;
  if (typeof sport !== 'string' || !VALID_SPORTS.has(sport)) return null;
  const date = r.date;
  if (typeof date !== 'string' || !isValidKey(date)) return null;

  const durationMin = finiteNonNeg(r.durationMin) ?? 0;
  const mood: MoodId =
    typeof r.mood === 'string' && VALID_MOODS.has(r.mood) ? (r.mood as MoodId) : 'good';
  const distanceKm = finiteNonNeg(r.distanceKm);
  const reps = finiteNonNeg(r.reps);

  if (sport === 'pullup') {
    if (!reps || reps <= 0) return null;
  } else if (!distanceKm || distanceKm <= 0) {
    return null;
  }
  if (sport !== 'pullup' && durationMin <= 0) return null;

  const w: Workout = {
    id: typeof r.id === 'string' && r.id ? r.id : newId(),
    sport: sport as SportId,
    date,
    durationMin: Math.min(1440, Math.round(durationMin * 10) / 10),
    mood,
    createdAt:
      typeof r.createdAt === 'number' && Number.isFinite(r.createdAt)
        ? r.createdAt
        : Date.now(),
  };
  if (distanceKm && distanceKm > 0) w.distanceKm = Math.min(100000, distanceKm);
  const sets = finiteNonNeg(r.sets);
  if (sets && sets > 0) w.sets = Math.round(sets);
  if (reps && reps > 0) w.reps = Math.round(reps);
  if (typeof r.stroke === 'string' && VALID_STROKES.has(r.stroke)) {
    w.stroke = r.stroke as SwimStroke;
  }
  const maxSpeed = finiteNonNeg(r.maxSpeed);
  if (maxSpeed && maxSpeed > 0) w.maxSpeed = Math.min(500, maxSpeed);
  const drop = finiteNonNeg(r.drop);
  if (drop && drop > 0) w.drop = Math.round(drop);
  if (typeof r.resort === 'string' && r.resort.trim()) w.resort = r.resort.trim().slice(0, 30);
  const elevation = finiteNonNeg(r.elevation);
  if (elevation && elevation > 0) w.elevation = Math.round(elevation);
  if (typeof r.note === 'string' && r.note.trim()) w.note = r.note.trim().slice(0, 140);
  const updatedAt = finiteNonNeg(r.updatedAt);
  if (updatedAt !== undefined && updatedAt > 0) w.updatedAt = updatedAt;
  return w;
}

function sanitizeProfile(raw: unknown, base: Profile): Profile {
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const nickname =
    typeof r.nickname === 'string' && r.nickname.trim()
      ? r.nickname.trim().slice(0, 12)
      : base.nickname;
  const goalRaw = finiteNonNeg(r.weeklyGoal);
  const weeklyGoal = goalRaw ? Math.min(7, Math.max(1, Math.round(goalRaw))) : base.weeklyGoal;
  const focus = Array.isArray(r.focusSports)
    ? (r.focusSports.filter(
        (s): s is SportId => typeof s === 'string' && VALID_SPORTS.has(s),
      ) as SportId[])
    : base.focusSports;
  return {
    nickname,
    weeklyGoal,
    focusSports: focus.length ? [...new Set(focus)] : [...CORE_SPORTS],
    joinedAt:
      typeof r.joinedAt === 'number' && Number.isFinite(r.joinedAt) ? r.joinedAt : base.joinedAt,
    onboarded: r.onboarded === true,
    isDemo: r.isDemo === true,
  };
}

function normalizeState(raw: unknown): AppState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.workouts)) return null;
  const base = defaultState();
  const profile = sanitizeProfile(r.profile, base.profile);
  const seen = new Set<string>();
  const workouts: Workout[] = [];
  for (const item of r.workouts) {
    const w = sanitizeWorkout(item);
    if (!w) continue;
    if (seen.has(w.id)) w.id = newId();
    seen.add(w.id);
    // 丢弃未来日期的异常数据
    if (w.date > todayKey()) continue;
    workouts.push(w);
  }
  const profileUpdatedAt =
    typeof r.profileUpdatedAt === 'number' &&
    Number.isFinite(r.profileUpdatedAt) &&
    r.profileUpdatedAt > 0
      ? r.profileUpdatedAt
      : profile.joinedAt;
  return {
    version: STATE_VERSION,
    profile,
    workouts,
    profileUpdatedAt,
    deletions: sanitizeDeletions(r.deletions),
  };
}

function sanitizeDeletions(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!id || typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
    out[id] = value;
  }
  return out;
}

/** 校验并规范化云端同步文件内容（保留未来日期记录，避免跨时区设备同步时丢失） */
export function normalizeSyncedSnapshot(raw: unknown): SyncState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.workouts)) return null;
  const base = defaultState();
  const profile = sanitizeProfile(r.profile, base.profile);
  const seen = new Set<string>();
  const workouts: Workout[] = [];
  for (const item of r.workouts) {
    const w = sanitizeWorkout(item);
    if (!w) continue;
    if (seen.has(w.id)) w.id = newId();
    seen.add(w.id);
    workouts.push(w);
  }
  const profileUpdatedAt =
    typeof r.profileUpdatedAt === 'number' &&
    Number.isFinite(r.profileUpdatedAt) &&
    r.profileUpdatedAt > 0
      ? r.profileUpdatedAt
      : profile.joinedAt;
  return { profile, profileUpdatedAt, workouts, deletions: sanitizeDeletions(r.deletions) };
}

function loadFromStorage(): AppState {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (!text) return defaultState();
    const parsed = normalizeState(JSON.parse(text));
    return parsed ?? defaultState();
  } catch {
    return defaultState();
  }
}

let state: AppState = loadFromStorage();
const listeners = new Set<() => void>();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 存储空间不足或被禁用时静默失败，内存状态仍可用
  }
}

function setState(next: AppState) {
  state = next;
  persist();
  listeners.forEach((l) => l());
}

export function subscribeAppState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAppState(): AppState {
  return state;
}

/** 应用云端合并结果（由云同步引擎调用） */
export function applySyncedSnapshot(snapshot: SyncState) {
  setState({
    version: STATE_VERSION,
    profile: snapshot.profile,
    profileUpdatedAt: snapshot.profileUpdatedAt,
    workouts: snapshot.workouts,
    deletions: snapshot.deletions,
  });
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribeAppState, getAppState, getAppState);
}

function unlockedIds(workouts: Workout[]): Set<string> {
  return new Set(
    evaluateBadges(computeStats(workouts))
      .filter((b) => b.unlocked)
      .map((b) => b.id),
  );
}

function diffNewBadges(before: Set<string>, afterWorkouts: Workout[]): BadgeStatus[] {
  return evaluateBadges(computeStats(afterWorkouts)).filter(
    (b) => b.unlocked && !before.has(b.id),
  );
}

export type WorkoutInput = Omit<Workout, 'id' | 'createdAt'>;

export const actions = {
  completeOnboarding(input: {
    nickname: string;
    weeklyGoal: number;
    focusSports: SportId[];
  }) {
    setState({
      version: STATE_VERSION,
      profile: {
        nickname: input.nickname.trim().slice(0, 12) || '运动者',
        weeklyGoal: Math.min(7, Math.max(1, Math.round(input.weeklyGoal))),
        focusSports: input.focusSports.length ? input.focusSports : [...CORE_SPORTS],
        joinedAt: Date.now(),
        onboarded: true,
        isDemo: false,
      },
      workouts: [],
      profileUpdatedAt: Date.now(),
      deletions: {},
    });
  },

  updateProfile(patch: Partial<Pick<Profile, 'nickname' | 'weeklyGoal' | 'focusSports'>>) {
    const nextProfile: Profile = { ...state.profile, ...patch };
    if (patch.nickname !== undefined) {
      nextProfile.nickname = patch.nickname.trim().slice(0, 12) || state.profile.nickname;
    }
    if (patch.weeklyGoal !== undefined) {
      nextProfile.weeklyGoal = Math.min(7, Math.max(1, Math.round(patch.weeklyGoal)));
    }
    setState({ ...state, profile: nextProfile, profileUpdatedAt: Date.now() });
  },

  addWorkout(input: WorkoutInput): { workout: Workout; newBadges: BadgeStatus[] } {
    const before = unlockedIds(state.workouts);
    const now = Date.now();
    const workout: Workout = {
      ...input,
      id: newId(),
      createdAt: now,
      updatedAt: now,
    };
    const workouts = [...state.workouts, workout];
    setState({ ...state, workouts });
    return { workout, newBadges: diffNewBadges(before, workouts) };
  },

  updateWorkout(
    id: string,
    input: WorkoutInput,
  ): { workout: Workout | null; newBadges: BadgeStatus[] } {
    const existing = state.workouts.find((w) => w.id === id);
    if (!existing) return { workout: null, newBadges: [] };
    const before = unlockedIds(state.workouts);
    const updated: Workout = {
      ...input,
      id,
      createdAt: existing.createdAt,
      updatedAt: Date.now(),
    };
    const workouts = state.workouts.map((w) => (w.id === id ? updated : w));
    setState({ ...state, workouts });
    return { workout: updated, newBadges: diffNewBadges(before, workouts) };
  },

  deleteWorkout(id: string): Workout | null {
    const removed = state.workouts.find((w) => w.id === id) ?? null;
    if (!removed) return null;
    setState({
      ...state,
      workouts: state.workouts.filter((w) => w.id !== id),
      deletions: { ...state.deletions, [id]: Date.now() },
    });
    return removed;
  },

  loadDemo() {
    const now = Date.now();
    const demo = createDemoState();
    const demoIds = new Set(demo.workouts.map((w) => w.id));
    const deletions = { ...state.deletions };
    for (const w of state.workouts) {
      if (!demoIds.has(w.id)) deletions[w.id] = now;
    }
    setState({ ...demo, profileUpdatedAt: now, deletions });
  },

  clearWorkouts() {
    const now = Date.now();
    const deletions = { ...state.deletions };
    for (const w of state.workouts) deletions[w.id] = now;
    setState({
      ...state,
      profile: { ...state.profile, isDemo: false, onboarded: true },
      profileUpdatedAt: now,
      workouts: [],
      deletions,
    });
  },

  exportJSON(): string {
    return JSON.stringify(
      {
        app: 'MileMark',
        version: STATE_VERSION,
        exportedAt: new Date().toISOString(),
        profile: state.profile,
        profileUpdatedAt: state.profileUpdatedAt,
        workouts: state.workouts,
        deletions: state.deletions,
      },
      null,
      2,
    );
  },

  importJSON(raw: unknown): { ok: true; imported: number; skipped: number } | { ok: false; error: string } {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: '文件内容不是有效的 MileMark 备份' };
    }
    const r = raw as Record<string, unknown>;
    if (!Array.isArray(r.workouts)) {
      return { ok: false, error: '备份文件中缺少运动记录' };
    }
    const base = state.profile.onboarded ? state.profile : defaultState().profile;
    const importedProfile = sanitizeProfile(r.profile, base);
    const today = todayKey();
    const workouts: Workout[] = [];
    const seen = new Set<string>();
    let skipped = 0;
    for (const item of r.workouts) {
      const w = sanitizeWorkout(item);
      if (!w || w.date > today) {
        skipped += 1;
        continue;
      }
      if (seen.has(w.id)) w.id = newId();
      seen.add(w.id);
      workouts.push(w);
    }
    if (r.workouts.length > 0 && workouts.length === 0) {
      return { ok: false, error: '没有可导入的有效训练记录' };
    }
    const now = Date.now();
    const importedIds = new Set(workouts.map((w) => w.id));
    const deletions = { ...state.deletions };
    for (const w of state.workouts) {
      if (!importedIds.has(w.id)) deletions[w.id] = now;
    }
    setState({
      version: STATE_VERSION,
      profile: {
        ...importedProfile,
        nickname: importedProfile.nickname || base.nickname,
        onboarded: true,
        isDemo: false,
      },
      profileUpdatedAt: now,
      workouts,
      deletions,
    });
    return { ok: true, imported: workouts.length, skipped };
  },
};
