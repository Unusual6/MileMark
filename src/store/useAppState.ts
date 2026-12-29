import { useSyncExternalStore } from 'react';
import { evaluateBadges, type BadgeStatus } from '../data/badges';
import { createDemoState } from '../data/demo';
import { CORE_SPORTS, MOODS, SPORT_IDS } from '../data/sports';
import { isValidKey, todayKey } from '../lib/date';
import { computeStats } from '../lib/stats';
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
  return { version: STATE_VERSION, profile, workouts };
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

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): AppState {
  return state;
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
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
    setState({ ...state, profile: nextProfile });
  },

  addWorkout(input: WorkoutInput): { workout: Workout; newBadges: BadgeStatus[] } {
    const before = unlockedIds(state.workouts);
    const workout: Workout = {
      ...input,
      id: newId(),
      createdAt: Date.now(),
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
    };
    const workouts = state.workouts.map((w) => (w.id === id ? updated : w));
    setState({ ...state, workouts });
    return { workout: updated, newBadges: diffNewBadges(before, workouts) };
  },

  deleteWorkout(id: string): Workout | null {
    const removed = state.workouts.find((w) => w.id === id) ?? null;
    if (!removed) return null;
    setState({ ...state, workouts: state.workouts.filter((w) => w.id !== id) });
    return removed;
  },

  loadDemo() {
    setState(createDemoState());
  },

  clearWorkouts() {
    setState({
      ...state,
      profile: { ...state.profile, isDemo: false, onboarded: true },
      workouts: [],
    });
  },

  exportJSON(): string {
    return JSON.stringify(
      {
        app: 'MileMark',
        version: STATE_VERSION,
        exportedAt: new Date().toISOString(),
        profile: state.profile,
        workouts: state.workouts,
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
    setState({
      version: STATE_VERSION,
      profile: {
        ...importedProfile,
        nickname: importedProfile.nickname || base.nickname,
        onboarded: true,
        isDemo: false,
      },
      workouts,
    });
    return { ok: true, imported: workouts.length, skipped };
  },
};
