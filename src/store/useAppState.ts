import { useSyncExternalStore } from 'react';
import { evaluateBadges, type BadgeStatus } from '../data/badges';
import { createDemoState } from '../data/demo';
import {
  CORE_SPORTS,
  CUSTOM_SPORT_COLORS,
  MAX_CUSTOM_SPORTS,
  MOODS,
  PRESET_SPORT_IDS,
  SPORT_ICON_KEYS,
  SPORT_IDS,
  SPORTS,
  isCustomSportId,
  selectableSportIds,
} from '../data/sports';
import { isValidKey, todayKey } from '../lib/date';
import { computeStats } from '../lib/stats';
import type { SyncState } from '../lib/sync';
import {
  SWIM_STROKES,
  type AccountInfo,
  type AppState,
  type CustomSport,
  type MoodId,
  type Profile,
  type SportIconKey,
  type SportId,
  type SportMetric,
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
      sportOrder: [],
      customSports: [],
      joinedAt: Date.now(),
      onboarded: false,
      isDemo: false,
    },
    workouts: [],
    profileUpdatedAt: 0,
    deletions: {},
    account: null,
  };
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function randomCustomSuffix(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 8; i += 1) out += chars[bytes[i] % chars.length];
  } else {
    for (let i = 0; i < 8; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function sanitizeCustomSports(raw: unknown): CustomSport[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomSport[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  for (const item of raw) {
    if (out.length >= MAX_CUSTOM_SPORTS) break;
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !isCustomSportId(r.id) || seenIds.has(r.id)) continue;
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 8) : '';
    if (!name || seenNames.has(name.toLowerCase())) continue;
    const icon =
      typeof r.icon === 'string' && (SPORT_ICON_KEYS as string[]).includes(r.icon)
        ? (r.icon as SportIconKey)
        : 'activity';
    const color =
      typeof r.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.color)
        ? r.color.toUpperCase()
        : CUSTOM_SPORT_COLORS[6];
    const metric: SportMetric =
      r.metric === 'distance' || r.metric === 'reps' || r.metric === 'duration'
        ? r.metric
        : 'duration';
    const createdAt =
      typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) && r.createdAt > 0
        ? r.createdAt
        : Date.now();
    seenIds.add(r.id);
    seenNames.add(name.toLowerCase());
    out.push({ id: r.id, name, icon, color, metric, createdAt });
  }
  return out;
}

function sanitizeAccount(raw: unknown): AccountInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.provider !== 'github') return null;
  if (typeof r.login !== 'string' || !r.login.trim()) return null;
  const account: AccountInfo = {
    provider: 'github',
    id: typeof r.id === 'number' && Number.isFinite(r.id) && r.id > 0 ? Math.round(r.id) : null,
    login: r.login.trim().slice(0, 39),
    updatedAt:
      typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) && r.updatedAt > 0
        ? r.updatedAt
        : 0,
  };
  if (typeof r.name === 'string' && r.name.trim()) account.name = r.name.trim().slice(0, 60);
  if (
    typeof r.avatarUrl === 'string' &&
    /^https:\/\//i.test(r.avatarUrl) &&
    r.avatarUrl.length <= 500
  ) {
    account.avatarUrl = r.avatarUrl;
  }
  return account;
}

function finiteNonNeg(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return undefined;
  return v;
}

function sanitizeWorkout(raw: unknown, customSports: readonly CustomSport[] = []): Workout | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const sport = r.sport;
  if (typeof sport !== 'string') return null;
  const builtin = VALID_SPORTS.has(sport);
  if (!builtin && !isCustomSportId(sport)) return null;
  const date = r.date;
  if (typeof date !== 'string' || !isValidKey(date)) return null;

  const durationMin = finiteNonNeg(r.durationMin) ?? 0;
  const mood: MoodId =
    typeof r.mood === 'string' && VALID_MOODS.has(r.mood) ? (r.mood as MoodId) : 'good';
  const distanceKm = finiteNonNeg(r.distanceKm);
  let repSets: number[] | undefined;
  if (sport === 'pullup' && Array.isArray(r.repSets)) {
    const list: number[] = [];
    for (const item of r.repSets) {
      const v = finiteNonNeg(item);
      if (v === undefined || v <= 0) continue;
      list.push(Math.min(2000, Math.max(1, Math.round(v))));
      if (list.length >= 200) break;
    }
    if (list.length > 0) repSets = list;
  }
  const derivedReps = repSets ? repSets.reduce((sum, n) => sum + n, 0) : undefined;
  const reps = derivedReps ?? finiteNonNeg(r.reps);

  // 自定义运动按定义决定校验方式；定义暂缺时（如云端定义尚未同步）按通用规则保留数据
  let metric: SportMetric | null;
  if (builtin) {
    metric = sport === 'pullup' ? 'reps' : 'distance';
  } else {
    metric = customSports.find((c) => c.id === sport)?.metric ?? null;
  }
  if (metric === 'reps') {
    if (!reps || reps <= 0) return null;
  } else if (metric === 'distance') {
    if (!distanceKm || distanceKm <= 0) return null;
    if (durationMin <= 0) return null;
  } else if (metric === 'duration') {
    if (durationMin <= 0) return null;
  } else if (!(durationMin > 0 || (reps ?? 0) > 0 || (distanceKm ?? 0) > 0)) {
    return null;
  }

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
  if (repSets) {
    w.repSets = repSets;
    w.sets = repSets.length;
    w.reps = repSets.reduce((sum, n) => sum + n, 0);
  } else {
    const sets = finiteNonNeg(r.sets);
    if (sets && sets > 0) w.sets = Math.round(sets);
    if (reps && reps > 0) w.reps = Math.round(reps);
  }
  if (typeof r.stroke === 'string' && VALID_STROKES.has(r.stroke)) {
    w.stroke = r.stroke as SwimStroke;
  }
  if (sport === 'pullup' && (r.pullupType === 'pullup' || r.pullupType === 'muscleup')) {
    w.pullupType = r.pullupType;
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

function normalizeSportOrder(order: readonly SportId[], allowed: Set<string>): SportId[] {
  const out: SportId[] = [];
  for (const id of order) {
    if (typeof id === 'string' && allowed.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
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
  const customSports = Array.isArray(r.customSports)
    ? sanitizeCustomSports(r.customSports)
    : base.customSports;
  const customIds = new Set(customSports.map((c) => c.id));
  const validSport = (s: unknown): s is SportId =>
    typeof s === 'string' && (VALID_SPORTS.has(s) || customIds.has(s));
  const focus = Array.isArray(r.focusSports)
    ? r.focusSports.filter(validSport)
    : base.focusSports.filter(validSport);
  const orderAllowed = new Set<string>([...PRESET_SPORT_IDS, ...customIds]);
  const rawOrder = Array.isArray(r.sportOrder)
    ? r.sportOrder
    : base.sportOrder.filter((id) => orderAllowed.has(id));
  const sportOrder = normalizeSportOrder(rawOrder as SportId[], orderAllowed);
  return {
    nickname,
    weeklyGoal,
    focusSports: focus.length ? [...new Set(focus)] : [...CORE_SPORTS],
    sportOrder,
    customSports,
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
    const w = sanitizeWorkout(item, profile.customSports);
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
    account: sanitizeAccount(r.account),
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
    const w = sanitizeWorkout(item, profile.customSports);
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
  return {
    profile,
    profileUpdatedAt,
    workouts,
    deletions: sanitizeDeletions(r.deletions),
    account: sanitizeAccount(r.account),
  };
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
    account: sanitizeAccount(snapshot.account),
  });
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribeAppState, getAppState, getAppState);
}

function unlockedIds(workouts: Workout[], customSports: readonly CustomSport[]): Set<string> {
  return new Set(
    evaluateBadges(computeStats(workouts, undefined, customSports))
      .filter((b) => b.unlocked)
      .map((b) => b.id),
  );
}

function diffNewBadges(
  before: Set<string>,
  afterWorkouts: Workout[],
  customSports: readonly CustomSport[],
): BadgeStatus[] {
  return evaluateBadges(computeStats(afterWorkouts, undefined, customSports)).filter(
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
        sportOrder: [],
        customSports: state.profile.customSports ?? [],
        joinedAt: Date.now(),
        onboarded: true,
        isDemo: false,
      },
      workouts: [],
      profileUpdatedAt: Date.now(),
      deletions: {},
      account: state.account,
    });
  },

  updateProfile(
    patch: Partial<
      Pick<Profile, 'nickname' | 'weeklyGoal' | 'focusSports' | 'customSports' | 'sportOrder'>
    >,
  ) {
    const nextProfile: Profile = { ...state.profile, ...patch };
    if (patch.nickname !== undefined) {
      nextProfile.nickname = patch.nickname.trim().slice(0, 12) || state.profile.nickname;
    }
    if (patch.weeklyGoal !== undefined) {
      nextProfile.weeklyGoal = Math.min(7, Math.max(1, Math.round(patch.weeklyGoal)));
    }
    if (patch.sportOrder !== undefined) {
      const allowed = new Set<string>([
        ...PRESET_SPORT_IDS,
        ...(nextProfile.customSports ?? []).map((c) => c.id),
      ]);
      nextProfile.sportOrder = normalizeSportOrder(patch.sportOrder, allowed);
    }
    setState({ ...state, profile: nextProfile, profileUpdatedAt: Date.now() });
  },

  /** 保存运动标签自定义排序（补全其余可选运动，仅保留有效项） */
  setSportOrder(order: readonly SportId[]) {
    const customSports = state.profile.customSports ?? [];
    const allowed = new Set<string>([...PRESET_SPORT_IDS, ...customSports.map((c) => c.id)]);
    const picked = normalizeSportOrder(order, allowed);
    const complete = [
      ...picked,
      ...selectableSportIds(customSports).filter((id) => !picked.includes(id)),
    ];
    const prev = state.profile.sportOrder ?? [];
    if (complete.length === prev.length && complete.every((id, i) => id === prev[i])) return;
    setState({
      ...state,
      profile: { ...state.profile, sportOrder: complete },
      profileUpdatedAt: Date.now(),
    });
  },

  setAccount(account: AccountInfo | null) {
    setState({ ...state, account });
  },

  addCustomSport(input: {
    name: string;
    icon: SportIconKey;
    color: string;
    metric: SportMetric;
  }): { ok: true; sport: CustomSport } | { ok: false; error: string } {
    const name = input.name.trim().slice(0, 8);
    if (!name) return { ok: false, error: '请填写运动名称' };
    const existing = state.profile.customSports ?? [];
    if (existing.length >= MAX_CUSTOM_SPORTS) {
      return { ok: false, error: `最多创建 ${MAX_CUSTOM_SPORTS} 个自定义运动` };
    }
    const lower = name.toLowerCase();
    if (
      PRESET_SPORT_IDS.some((id) => SPORTS[id].name.toLowerCase() === lower) ||
      existing.some((s) => s.name.toLowerCase() === lower)
    ) {
      return { ok: false, error: `已有名为「${name}」的运动` };
    }
    const icon: SportIconKey = (SPORT_ICON_KEYS as string[]).includes(input.icon)
      ? input.icon
      : 'activity';
    const color = /^#[0-9a-fA-F]{6}$/.test(input.color)
      ? input.color.toUpperCase()
      : CUSTOM_SPORT_COLORS[6];
    const metric: SportMetric =
      input.metric === 'distance' || input.metric === 'reps' || input.metric === 'duration'
        ? input.metric
        : 'duration';
    const takenIds = new Set(existing.map((s) => s.id));
    let id = `custom-${randomCustomSuffix()}`;
    for (let attempt = 0; attempt < 5 && takenIds.has(id); attempt += 1) {
      id = `custom-${randomCustomSuffix()}`;
    }
    const sport: CustomSport = { id, name, icon, color, metric, createdAt: Date.now() };
    setState({
      ...state,
      profile: { ...state.profile, customSports: [...existing, sport] },
      profileUpdatedAt: Date.now(),
    });
    return { ok: true, sport };
  },

  removeCustomSport(id: string): { ok: true } | { ok: false; error: string } {
    const existing = state.profile.customSports ?? [];
    if (!existing.some((s) => s.id === id)) {
      return { ok: false, error: '未找到该自定义运动' };
    }
    const count = state.workouts.filter((w) => w.sport === id).length;
    if (count > 0) {
      return { ok: false, error: `该类型下还有 ${count} 条训练记录，无法删除` };
    }
    setState({
      ...state,
      profile: {
        ...state.profile,
        customSports: existing.filter((s) => s.id !== id),
        focusSports: state.profile.focusSports.filter((s) => s !== id),
        sportOrder: (state.profile.sportOrder ?? []).filter((s) => s !== id),
      },
      profileUpdatedAt: Date.now(),
    });
    return { ok: true };
  },

  addWorkout(input: WorkoutInput): { workout: Workout; newBadges: BadgeStatus[] } {
    const customSports = state.profile.customSports ?? [];
    const before = unlockedIds(state.workouts, customSports);
    const now = Date.now();
    const workout: Workout = {
      ...input,
      id: newId(),
      createdAt: now,
      updatedAt: now,
    };
    const workouts = [...state.workouts, workout];
    setState({ ...state, workouts });
    return { workout, newBadges: diffNewBadges(before, workouts, customSports) };
  },

  updateWorkout(
    id: string,
    input: WorkoutInput,
  ): { workout: Workout | null; newBadges: BadgeStatus[] } {
    const existing = state.workouts.find((w) => w.id === id);
    if (!existing) return { workout: null, newBadges: [] };
    const customSports = state.profile.customSports ?? [];
    const before = unlockedIds(state.workouts, customSports);
    const updated: Workout = {
      ...input,
      id,
      createdAt: existing.createdAt,
      updatedAt: Date.now(),
    };
    const workouts = state.workouts.map((w) => (w.id === id ? updated : w));
    setState({ ...state, workouts });
    return { workout: updated, newBadges: diffNewBadges(before, workouts, customSports) };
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
    setState({ ...demo, account: state.account, profileUpdatedAt: now, deletions });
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
        account: state.account,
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
      const w = sanitizeWorkout(item, importedProfile.customSports);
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
      account: sanitizeAccount(r.account) ?? state.account,
    });
    return { ok: true, imported: workouts.length, skipped };
  },
};
