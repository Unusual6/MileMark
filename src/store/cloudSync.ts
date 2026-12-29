import { useSyncExternalStore } from 'react';
import {
  GitHubSyncError,
  fetchCloudFile,
  putCloudFile,
  type CloudTarget,
} from '../lib/github';
import {
  buildEnvelope,
  envelopeToJson,
  mergeSyncStates,
  syncStatesEqual,
  type SyncState,
} from '../lib/sync';
import { accountFromGitHub, fetchGitHubAccount } from '../lib/oauth';
import {
  actions,
  applySyncedSnapshot,
  getAppState,
  normalizeSyncedSnapshot,
  subscribeAppState,
} from './useAppState';

const CONFIG_KEY = 'milemark-cloud-v1';
const CONFIG_VERSION = 1;
const AUTO_SYNC_DELAY = 2500;
/** 页面保持可见时的静默刷新间隔：多设备改动最迟约 1 分钟同步到本机 */
const AUTO_REFRESH_DELAY = 60000;
/** 自动同步失败后的重试退避：15 秒起倍增，最长 2 分钟 */
const AUTO_RETRY_BASE = 15000;
const AUTO_RETRY_MAX = 120000;

interface StoredConfig extends CloudTarget {
  version: number;
  auth: CloudAuthMode;
  lastSyncAt: number | null;
}

export type CloudAuthMode = 'oauth' | 'token';

export interface CloudConfigInput {
  owner: string;
  repo: string;
  branch: string;
  path: string;
  token: string;
}

export interface CloudStatus {
  configured: boolean;
  /** 连接方式：GitHub 账号登录（OAuth）或手动 Fine-grained Token */
  authMode: CloudAuthMode | null;
  syncing: boolean;
  /** 正在完成 GitHub 账号登录与首次同步 */
  authenticating: boolean;
  lastSyncAt: number | null;
  error: string | null;
  target: { owner: string; repo: string; branch: string; path: string } | null;
  /** 有尚未上传的本地改动 */
  pending: boolean;
}

export interface SyncResult {
  ok: boolean;
  error?: string;
}

function loadConfig(): StoredConfig | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const text = localStorage.getItem(CONFIG_KEY);
    if (!text) return null;
    const raw = JSON.parse(text) as Partial<StoredConfig> | null;
    if (!raw || typeof raw !== 'object') return null;
    const owner = typeof raw.owner === 'string' ? raw.owner.trim() : '';
    const repo = typeof raw.repo === 'string' ? raw.repo.trim() : '';
    const branch = typeof raw.branch === 'string' && raw.branch.trim() ? raw.branch.trim() : 'main';
    const path =
      typeof raw.path === 'string' && raw.path.trim() ? raw.path.trim() : 'milemark-state.json';
    const token = typeof raw.token === 'string' ? raw.token.trim() : '';
    if (!owner || !repo || !token) return null;
    return {
      version: CONFIG_VERSION,
      owner,
      repo,
      branch,
      path,
      token,
      auth: raw.auth === 'oauth' ? 'oauth' : 'token',
      lastSyncAt:
        typeof raw.lastSyncAt === 'number' && Number.isFinite(raw.lastSyncAt)
          ? raw.lastSyncAt
          : null,
    };
  } catch {
    return null;
  }
}

let config: StoredConfig | null = loadConfig();
let syncing = false;
let authenticating = false;
let pending = false;
let error: string | null = null;
let lastSyncAt: number | null = config?.lastSyncAt ?? null;
let applyingRemote = false;
let inFlight: Promise<SyncResult> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = AUTO_RETRY_BASE;
let started = false;

const listeners = new Set<() => void>();

function buildSnapshot(): CloudStatus {
  return {
    configured: Boolean(config),
    authMode: config?.auth ?? null,
    syncing,
    authenticating,
    lastSyncAt,
    error,
    target: config
      ? { owner: config.owner, repo: config.repo, branch: config.branch, path: config.path }
      : null,
    pending,
  };
}

let snapshot: CloudStatus = buildSnapshot();

function emit() {
  snapshot = buildSnapshot();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCloudSync(): CloudStatus {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => snapshot,
  );
}

/** 读取当前状态快照（供测试与非组件代码使用） */
export function getCloudStatus(): CloudStatus {
  return snapshot;
}

export function formatSyncTime(ts: number | null): string {
  if (!ts) return '尚未同步';
  const date = new Date(ts);
  const now = new Date();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) return `今天 ${hh}:${mm}`;
  return `${date.getMonth() + 1}月${date.getDate()}日 ${hh}:${mm}`;
}

function persistConfig() {
  if (typeof localStorage === 'undefined') return;
  try {
    if (!config) localStorage.removeItem(CONFIG_KEY);
    else localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // 存储不可用时仅本次会话有效
  }
}

function currentLocalState(): SyncState {
  const current = getAppState();
  return {
    profile: current.profile,
    profileUpdatedAt: current.profileUpdatedAt || current.profile.joinedAt,
    workouts: current.workouts,
    deletions: current.deletions ?? {},
    account: current.account,
  };
}

function isActiveTarget(target: CloudTarget): boolean {
  return Boolean(
    config &&
      config.owner === target.owner &&
      config.repo === target.repo &&
      config.branch === target.branch &&
      config.path === target.path &&
      config.token === target.token,
  );
}

function errorMessage(err: unknown): string {
  if (err instanceof GitHubSyncError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return '同步失败，请稍后重试';
}

function normalizeInput(
  input: CloudConfigInput,
): { ok: true; value: CloudTarget } | { ok: false; error: string } {
  const clean = (v: string) => v.replace(/[\r\n\t]/g, '').trim();
  const owner = clean(input.owner).replace(/^@/, '');
  const repo = clean(input.repo).replace(/^\/+|\/+$/g, '');
  const branch = clean(input.branch) || 'main';
  const path = clean(input.path).replace(/^\/+|\/+$/g, '') || 'milemark-state.json';
  const token = input.token.replace(/\s+/g, '');
  if (!owner) return { ok: false, error: '请填写 GitHub 用户名' };
  if (!repo) return { ok: false, error: '请填写私有仓库名' };
  if (path.includes('..')) return { ok: false, error: '文件路径不合法' };
  if (!token) return { ok: false, error: '请填写 Fine-grained Token' };
  return { ok: true, value: { owner, repo, branch, path, token } };
}

async function syncOnce(target: CloudTarget): Promise<void> {
  const remoteFile = await fetchCloudFile(target);
  if (!isActiveTarget(target)) return;

  let remote: SyncState | null = null;
  if (remoteFile) {
    let raw: unknown;
    try {
      raw = JSON.parse(remoteFile.text);
    } catch {
      throw new GitHubSyncError('云端文件不是有效的 JSON，已停止同步以免覆盖', 422);
    }
    if (
      raw &&
      typeof raw === 'object' &&
      !Array.isArray(raw) &&
      'app' in raw &&
      (raw as { app?: unknown }).app !== 'MileMark'
    ) {
      throw new GitHubSyncError('云端文件不是 MileMark 同步数据，已停止同步以免覆盖', 422);
    }
    remote = normalizeSyncedSnapshot(raw);
    if (!remote) throw new GitHubSyncError('云端文件格式无法识别，已停止同步以免覆盖', 422);
  }

  const local = currentLocalState();
  const merged = remote ? mergeSyncStates(local, remote) : local;
  const remoteNeedsUpdate = !remote || !syncStatesEqual(remote, merged);
  if (remoteNeedsUpdate) {
    const envelope = buildEnvelope(merged);
    await putCloudFile(
      target,
      envelopeToJson(envelope),
      remoteFile?.sha ?? null,
      'sync: update MileMark data',
    );
    if (!isActiveTarget(target)) return;
  }

  // 请求期间本机可能又有改动：不直接覆盖，留给下一轮同步合并
  if (!syncStatesEqual(currentLocalState(), local)) {
    pending = true;
    return;
  }
  if (!syncStatesEqual(local, merged)) {
    applyingRemote = true;
    try {
      applySyncedSnapshot(merged);
    } finally {
      applyingRemote = false;
    }
  }
}

async function syncWithRetry(target: CloudTarget): Promise<void> {
  let attempt = 0;
  for (;;) {
    try {
      await syncOnce(target);
      return;
    } catch (err) {
      // 云端文件版本冲突时自动拉取重试一次
      if (err instanceof GitHubSyncError && err.status === 409 && attempt === 0) {
        attempt = 1;
        continue;
      }
      throw err;
    }
  }
}

function clearRetry() {
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  retryDelay = AUTO_RETRY_BASE;
}

/** 网络抖动（0）、冲突/限流（409/429）与服务端错误（5xx）可自动重试；凭证、权限、数据格式问题重试无益 */
function shouldRetry(err: unknown): boolean {
  if (!(err instanceof GitHubSyncError)) return false;
  return err.status === 0 || err.status === 409 || err.status === 429 || err.status >= 500;
}

function scheduleRetry() {
  if (typeof window === 'undefined' || !config || retryTimer !== null) return;
  const delay = retryDelay;
  retryDelay = Math.min(retryDelay * 2, AUTO_RETRY_MAX);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (config) void syncNow();
  }, delay);
}

async function performSync(): Promise<SyncResult> {
  const target = config;
  if (!target) return { ok: false, error: '尚未配置云同步' };
  syncing = true;
  error = null;
  emit();
  try {
    await syncWithRetry(target);
    if (!isActiveTarget(target)) return { ok: false, error: '云同步已断开' };
    const now = Date.now();
    lastSyncAt = now;
    if (config) {
      config = { ...config, lastSyncAt: now };
      persistConfig();
    }
    error = null;
    clearRetry();
    return { ok: true };
  } catch (err) {
    const message = errorMessage(err);
    if (isActiveTarget(target)) {
      error = message;
      if (shouldRetry(err)) scheduleRetry();
    }
    return { ok: false, error: message };
  } finally {
    syncing = false;
    emit();
  }
}

async function drainQueue(): Promise<SyncResult> {
  let result: SyncResult = { ok: true };
  while (pending && config) {
    pending = false;
    emit();
    result = await performSync();
  }
  return result;
}

/** 立即执行一次「拉取 → 合并 → 推送」；并发调用会排队复用同一次同步 */
export function syncNow(): Promise<SyncResult> {
  if (!config) return Promise.resolve({ ok: false, error: '尚未配置云同步' });
  pending = true;
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (!inFlight) {
    inFlight = drainQueue().finally(() => {
      inFlight = null;
    });
  }
  emit();
  return inFlight;
}

/** 保存配置并执行首次同步；keepOnError 为 true 时失败也保留配置（用于 OAuth 登录） */
async function connectWithAuth(
  input: CloudConfigInput,
  auth: CloudAuthMode,
  keepOnError: boolean,
): Promise<SyncResult> {
  const normalized = normalizeInput(input);
  if (!normalized.ok) return { ok: false, error: normalized.error };

  if (auth === 'token') {
    try {
      const account = await fetchGitHubAccount(normalized.value.token);
      actions.setAccount(accountFromGitHub(account));
    } catch {
      // 账号信息仅用于展示用户 ID 与头像，读取失败不阻塞连接
    }
  }

  const previous = config;
  config = { version: CONFIG_VERSION, ...normalized.value, auth, lastSyncAt: null };
  lastSyncAt = null;
  error = null;
  pending = false;
  clearRetry();
  persistConfig();
  emit();

  const result = await syncNow();
  if (!result.ok) {
    if (keepOnError) {
      // 已拿到登录凭证时保留配置，首次同步失败可稍后重试，无需重新登录
      error = result.error ?? '首次同步失败，请稍后重试';
      emit();
      return result;
    }
    config = previous;
    lastSyncAt = previous?.lastSyncAt ?? null;
    error = result.error ?? '连接失败，请检查配置';
    persistConfig();
    emit();
    return result;
  }
  return result;
}

/** 使用 Fine-grained Token 连接；首次同步失败会回滚配置，方便修改表单重试 */
export function configureCloud(input: CloudConfigInput): Promise<SyncResult> {
  return connectWithAuth(input, 'token', false);
}

/** 使用 GitHub 账号登录（OAuth）连接；首次同步失败也保留配置，避免重复登录 */
export function connectWithOAuth(input: CloudConfigInput): Promise<SyncResult> {
  return connectWithAuth(input, 'oauth', true);
}

/** 标记正在完成 GitHub 账号登录（用于界面展示进度） */
export function setAuthenticating(value: boolean): void {
  if (authenticating === value) return;
  authenticating = value;
  emit();
}

/** 断开云同步：删除本机保存的 Token 与配置，本机及云端数据均保留 */
export function disconnectCloud(): void {
  config = null;
  pending = false;
  error = null;
  lastSyncAt = null;
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  clearRetry();
  persistConfig();
  emit();
}

function scheduleSync(delay: number) {
  if (typeof window === 'undefined') return;
  if (debounceTimer !== null) window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    if (config) void syncNow();
  }, delay);
}

/** 启动自动同步：本地改动后防抖推送，恢复网络或回到页面时拉取合并，页面常驻时定时刷新 */
export function startCloudSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;

  subscribeAppState(() => {
    if (applyingRemote || !config) return;
    pending = true;
    emit();
    scheduleSync(AUTO_SYNC_DELAY);
  });

  window.addEventListener('online', () => {
    if (config) scheduleSync(600);
  });
  window.addEventListener('focus', () => {
    if (config) scheduleSync(500);
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && config) scheduleSync(400);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && config) scheduleSync(400);
  });

  // 页面一直开着时定时静默拉取，及时发现其他设备的新改动
  window.setInterval(() => {
    if (!config || inFlight) return;
    if (document.visibilityState !== 'visible') return;
    void syncNow();
  }, AUTO_REFRESH_DELAY);

  if (config) scheduleSync(800);
}
