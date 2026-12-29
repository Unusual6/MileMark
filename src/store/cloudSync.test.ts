import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { decodeBase64Utf8, encodeBase64Utf8 } from '../lib/github';
import { accountFromGitHub } from '../lib/oauth';
import { buildEnvelope, envelopeToJson, type CloudEnvelope } from '../lib/sync';
import { todayKey } from '../lib/date';
import type { Workout } from '../types';

class MemoryStorage {
  private map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }
}

interface FakeFile {
  sha: string;
  text: string;
}

interface GitHubMock {
  file: FakeFile | null;
  /** 每次 PUT 前回调，可返回错误状态码模拟失败（返回 0 表示成功） */
  onPut?: (body: Record<string, string>) => number;
  putBodies: Array<Record<string, string>>;
  putHeaders: Array<Record<string, string>>;
  getCount: () => number;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function installGitHubMock(
  initial: FakeFile | null,
  options: { userStatus?: number } = {},
): GitHubMock {
  let getCount = 0;
  const mock: GitHubMock = {
    file: initial,
    putBodies: [],
    putHeaders: [],
    getCount: () => getCount,
  };

  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const method = (init.method ?? 'GET').toUpperCase();
    const headers = (init.headers ?? {}) as Record<string, string>;
    const path = url.pathname;

    if (method === 'GET' && path === '/user') {
      if (options.userStatus) {
        return jsonResponse({ message: 'user error' }, options.userStatus);
      }
      return jsonResponse({
        id: 583231,
        login: 'me',
        name: 'Mile Mark',
        avatar_url: 'https://avatars.example/me.png',
      });
    }

    if (method === 'GET' && path.includes('/contents/')) {
      getCount += 1;
      if (!mock.file) return jsonResponse({ message: 'Not Found' }, 404);
      return jsonResponse({
        sha: mock.file.sha,
        content: encodeBase64Utf8(mock.file.text),
        encoding: 'base64',
      });
    }

    if (method === 'GET' && path.includes('/branches/')) {
      return jsonResponse({ name: decodeURIComponent(path.split('/').pop() ?? '') });
    }

    if (method === 'GET' && /^\/repos\/[^/]+\/[^/]+$/.test(path)) {
      return jsonResponse({ full_name: path.replace('/repos/', '') });
    }

    if (method === 'PUT' && path.includes('/contents/')) {
      const body = JSON.parse(String(init.body)) as Record<string, string>;
      mock.putHeaders.push(headers);
      const failure = mock.onPut?.(body) ?? 0;
      if (failure) return jsonResponse({ message: 'conflict' }, failure);
      mock.putBodies.push(body);
      const nextSha = `sha-${mock.putBodies.length + 1}`;
      mock.file = { sha: nextSha, text: decodeBase64Utf8(body.content) };
      return jsonResponse({ content: { sha: nextSha } }, mock.putBodies.length === 1 ? 201 : 200);
    }

    return jsonResponse({ message: 'unexpected request' }, 500);
  });

  return mock;
}

const TARGET = {
  owner: 'me',
  repo: 'milemark-data',
  branch: 'main',
  path: 'milemark-state.json',
  token: 'github_pat_demo',
};

async function loadModules() {
  const app = await import('./useAppState');
  const cloud = await import('./cloudSync');
  return { app, cloud };
}

function readConfig(storage: MemoryStorage): Record<string, unknown> | null {
  const text = storage.getItem('milemark-cloud-v1');
  return text ? (JSON.parse(text) as Record<string, unknown>) : null;
}

function readPutEnvelope(mock: GitHubMock, index = 0): CloudEnvelope {
  const body = mock.putBodies[index];
  return JSON.parse(decodeBase64Utf8(body.content)) as CloudEnvelope;
}

let storage: MemoryStorage;

beforeEach(() => {
  vi.resetModules();
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('云同步引擎', () => {
  test('首次连接将本机数据写入空仓库并保存配置', async () => {
    const { app, cloud } = await loadModules();
    app.actions.completeOnboarding({ nickname: '同步者', weeklyGoal: 4, focusSports: ['run'] });
    const { workout } = app.actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    const mock = installGitHubMock(null);

    const res = await cloud.configureCloud(TARGET);
    expect(res).toEqual({ ok: true });

    expect(mock.putBodies).toHaveLength(1);
    expect('sha' in mock.putBodies[0]).toBe(false);
    const envelope = readPutEnvelope(mock);
    expect(envelope.app).toBe('MileMark');
    expect(envelope.schema).toBe(1);
    expect(envelope.workouts.map((w) => w.id)).toEqual([workout.id]);
    expect(envelope.account).toMatchObject({
      provider: 'github',
      id: 583231,
      login: 'me',
      name: 'Mile Mark',
      avatarUrl: 'https://avatars.example/me.png',
    });
    expect(typeof envelope.account?.updatedAt).toBe('number');
    expect(app.getAppState().account).toEqual(envelope.account);

    const config = readConfig(storage);
    expect(config).toMatchObject({ owner: 'me', repo: 'milemark-data', branch: 'main', auth: 'token' });
    expect(typeof config?.lastSyncAt).toBe('number');
    expect(cloud.getCloudStatus().authMode).toBe('token');
  });

  test('连接时拉取云端数据逐条合并，并把合并结果推回云端', async () => {
    const { app, cloud } = await loadModules();
    app.actions.completeOnboarding({ nickname: '本机', weeklyGoal: 4, focusSports: ['run'] });
    const local = app.actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    const removed = app.actions.addWorkout({
      sport: 'pullup',
      date: todayKey(),
      reps: 10,
      durationMin: 10,
      mood: 'good',
    });
    const remoteWorkout: Workout = {
      id: 'remote-1',
      sport: 'swim',
      date: '2026-12-01',
      distanceKm: 1.5,
      durationMin: 40,
      stroke: '自由泳',
      mood: 'push',
      createdAt: 1000,
      updatedAt: 1000,
    };
    const remote: CloudEnvelope = {
      app: 'MileMark',
      schema: 1,
      savedAt: 5000,
      profile: {
        nickname: '云端昵称',
        weeklyGoal: 5,
        focusSports: ['swim'],
        sportOrder: [],
        customSports: [],
        joinedAt: 500,
        onboarded: true,
        isDemo: false,
      },
      profileUpdatedAt: 9999999999999,
      workouts: [remoteWorkout],
      deletions: { [removed.workout.id]: 9999999999999 },
    };
    const mock = installGitHubMock({
      sha: 'remote-sha',
      text: envelopeToJson(remote),
    });

    const res = await cloud.configureCloud(TARGET);
    expect(res).toEqual({ ok: true });

    const state = app.getAppState();
    expect(state.profile.nickname).toBe('云端昵称');
    expect(state.workouts.map((w) => w.id).sort()).toEqual(
      [local.workout.id, 'remote-1'].sort(),
    );
    expect(state.deletions[removed.workout.id]).toBe(9999999999999);

    expect(mock.putBodies).toHaveLength(1);
    expect(mock.putBodies[0].sha).toBe('remote-sha');
    const pushed = readPutEnvelope(mock);
    expect(pushed.workouts.map((w) => w.id).sort()).toEqual(
      [local.workout.id, 'remote-1'].sort(),
    );
  });

  test('本机与云端一致时不重复写入（包含账号信息）', async () => {
    const { app, cloud } = await loadModules();
    const fixedNow = 1_700_000_000_000;
    vi.spyOn(Date, 'now').mockReturnValue(fixedNow);
    app.actions.completeOnboarding({ nickname: '同步者', weeklyGoal: 4, focusSports: ['run'] });
    app.actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    const state = app.getAppState();
    const expectedAccount = accountFromGitHub(
      {
        id: 583231,
        login: 'me',
        name: 'Mile Mark',
        avatarUrl: 'https://avatars.example/me.png',
      },
      fixedNow,
    );
    const envelope = buildEnvelope({
      profile: state.profile,
      profileUpdatedAt: state.profileUpdatedAt,
      workouts: state.workouts,
      deletions: state.deletions,
      account: expectedAccount,
    });
    const mock = installGitHubMock({ sha: 'same-sha', text: envelopeToJson(envelope) });

    const res = await cloud.configureCloud(TARGET);
    expect(res).toEqual({ ok: true });
    expect(mock.putBodies).toHaveLength(0);
    expect(app.getAppState().account).toEqual(expectedAccount);
  });

  test('读取 GitHub 账号信息失败不阻塞 Token 连接', async () => {
    const { app, cloud } = await loadModules();
    app.actions.completeOnboarding({ nickname: '同步者', weeklyGoal: 4, focusSports: ['swim'] });
    const mock = installGitHubMock(null, { userStatus: 500 });

    const res = await cloud.configureCloud(TARGET);
    expect(res).toEqual({ ok: true });
    expect(app.getAppState().account).toBeNull();
    expect(mock.putBodies).toHaveLength(1);
    expect(readPutEnvelope(mock).account).toBeNull();
  });

  test('云端带有更新的账号信息时同步到本机并写回云端', async () => {
    const { app, cloud } = await loadModules();
    app.actions.completeOnboarding({ nickname: '同步者', weeklyGoal: 4, focusSports: ['swim'] });
    const remoteAccount = {
      provider: 'github' as const,
      id: 42,
      login: 'remote-user',
      name: 'Remote',
      avatarUrl: 'https://avatars.example/remote.png',
      updatedAt: 9999999999999,
    };
    const remote: CloudEnvelope = {
      app: 'MileMark',
      schema: 1,
      savedAt: 5000,
      profile: app.getAppState().profile,
      profileUpdatedAt: 1,
      workouts: [],
      deletions: {},
      account: remoteAccount,
    };
    const mock = installGitHubMock({ sha: 'sha-remote', text: envelopeToJson(remote) });

    const res = await cloud.configureCloud(TARGET);
    expect(res).toEqual({ ok: true });
    expect(app.getAppState().account).toEqual(remoteAccount);
    expect(mock.putBodies).toHaveLength(1);
    expect(readPutEnvelope(mock).account).toEqual(remoteAccount);
  });

  test('连接失败时回滚配置并返回可读错误', async () => {
    const { app, cloud } = await loadModules();
    app.actions.completeOnboarding({ nickname: '同步者', weeklyGoal: 4, focusSports: ['run'] });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ message: 'Bad credentials' }, 401)),
    );

    const res = await cloud.configureCloud(TARGET);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('Token 无效');
    expect(readConfig(storage)).toBeNull();
    expect(await cloud.syncNow()).toEqual({ ok: false, error: '尚未配置云同步' });
  });

  test('参数不完整时不会发起网络请求', async () => {
    const { cloud } = await loadModules();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const res = await cloud.configureCloud({ ...TARGET, owner: '  ', token: '' });
    expect(res).toEqual({ ok: false, error: '请填写 GitHub 用户名' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(readConfig(storage)).toBeNull();
  });

  test('云端文件不是有效 JSON 或不是 MileMark 数据时拒绝覆盖', async () => {
    const { app, cloud } = await loadModules();
    app.actions.completeOnboarding({ nickname: '同步者', weeklyGoal: 4, focusSports: ['run'] });

    const invalid = installGitHubMock({ sha: 's1', text: 'not-json' });
    let res = await cloud.configureCloud(TARGET);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('不是有效的 JSON');
    expect(invalid.putBodies).toHaveLength(0);
    expect(readConfig(storage)).toBeNull();

    const foreign = installGitHubMock({ sha: 's2', text: JSON.stringify({ app: 'Other', workouts: [] }) });
    res = await cloud.configureCloud(TARGET);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('不是 MileMark');
    expect(foreign.putBodies).toHaveLength(0);
  });

  test('写入遇到 409 冲突时重新拉取合并后再写一次', async () => {
    const { app, cloud } = await loadModules();
    app.actions.completeOnboarding({ nickname: '同步者', weeklyGoal: 4, focusSports: ['run'] });
    const { workout: localWorkout } = app.actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    const remoteWorkout = (id: string, updatedAt: number): Workout => ({
      id,
      sport: 'run',
      date: '2026-12-01',
      distanceKm: 3,
      durationMin: 20,
      mood: 'good',
      createdAt: updatedAt,
      updatedAt,
    });
    const base: CloudEnvelope = {
      app: 'MileMark',
      schema: 1,
      savedAt: 1000,
      profile: {
        nickname: '云端',
        weeklyGoal: 4,
        focusSports: ['run'],
        sportOrder: [],
        customSports: [],
        joinedAt: 500,
        onboarded: true,
        isDemo: false,
      },
      profileUpdatedAt: 900,
      workouts: [remoteWorkout('r1', 800)],
      deletions: {},
    };
    const mock = installGitHubMock({ sha: 'sha-a', text: envelopeToJson(base) });
    let conflicts = 0;
    mock.onPut = () => {
      if (conflicts > 0) return 0;
      conflicts += 1;
      // 模拟另一台设备在两次请求之间提交了新版本
      mock.file = {
        sha: 'sha-b',
        text: envelopeToJson({
          ...base,
          savedAt: 2000,
          workouts: [...base.workouts, remoteWorkout('r2', 1500)],
        }),
      };
      return 409;
    };

    const res = await cloud.configureCloud(TARGET);
    expect(res).toEqual({ ok: true });
    expect(conflicts).toBe(1);
    expect(mock.getCount()).toBe(2);
    expect(mock.putBodies).toHaveLength(1);
    expect(mock.putBodies[0].sha).toBe('sha-b');
    const expected = [localWorkout.id, 'r1', 'r2'].sort();
    expect(readPutEnvelope(mock).workouts.map((w) => w.id).sort()).toEqual(expected);
    expect(app.getAppState().workouts.map((w) => w.id).sort()).toEqual(expected);
  });

  test('disconnectCloud 仅清除本机配置与 Token，保留本机数据', async () => {
    const { app, cloud } = await loadModules();
    app.actions.completeOnboarding({ nickname: '同步者', weeklyGoal: 4, focusSports: ['run'] });
    const { workout } = app.actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    const mock = installGitHubMock(null);
    await cloud.configureCloud(TARGET);
    expect(readConfig(storage)).not.toBeNull();

    cloud.disconnectCloud();
    expect(readConfig(storage)).toBeNull();
    expect(app.getAppState().workouts.map((w) => w.id)).toEqual([workout.id]);
    expect(mock.file).not.toBeNull();
    expect(await cloud.syncNow()).toEqual({ ok: false, error: '尚未配置云同步' });
  });

  test('formatSyncTime 处理空值与当天时间', async () => {
    const { cloud } = await loadModules();
    expect(cloud.formatSyncTime(null)).toBe('尚未同步');
    expect(cloud.formatSyncTime(Date.now())).toMatch(/^今天 \d{2}:\d{2}$/);
  });

  test('旧版配置缺少 auth 字段时按 Token 方式解析', async () => {
    storage.setItem(
      'milemark-cloud-v1',
      JSON.stringify({ ...TARGET, version: 1, lastSyncAt: 123 }),
    );
    const { cloud } = await loadModules();
    expect(cloud.getCloudStatus()).toMatchObject({
      configured: true,
      authMode: 'token',
      lastSyncAt: 123,
    });
  });

  test('connectWithOAuth 首次同步失败时保留配置，稍后可重试', async () => {
    const { app, cloud } = await loadModules();
    app.actions.completeOnboarding({ nickname: '同步者', weeklyGoal: 4, focusSports: ['run'] });
    app.actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    const mock = installGitHubMock(null);
    mock.onPut = () => 500;

    const res = await cloud.connectWithOAuth(TARGET);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('GitHub 返回错误（500）');
    expect(readConfig(storage)).toMatchObject({ owner: 'me', auth: 'oauth' });
    expect(cloud.getCloudStatus()).toMatchObject({
      configured: true,
      authMode: 'oauth',
      syncing: false,
      error: expect.stringContaining('500'),
    });

    mock.onPut = undefined;
    expect(await cloud.syncNow()).toEqual({ ok: true });
    expect(mock.putBodies).toHaveLength(1);
  });

  test('setAuthenticating 更新状态快照', async () => {
    const { cloud } = await loadModules();
    expect(cloud.getCloudStatus().authenticating).toBe(false);
    cloud.setAuthenticating(true);
    expect(cloud.getCloudStatus().authenticating).toBe(true);
    cloud.setAuthenticating(false);
    expect(cloud.getCloudStatus().authenticating).toBe(false);
  });
});

async function flushPromises(): Promise<void> {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
}

function installBrowserEnv() {
  const windowListeners = new Map<string, Set<(event: unknown) => void>>();
  const documentListeners = new Map<string, Set<(event: unknown) => void>>();
  const doc = {
    visibilityState: 'visible' as 'visible' | 'hidden',
    addEventListener(type: string, listener: (event: unknown) => void) {
      const set = documentListeners.get(type) ?? new Set<(event: unknown) => void>();
      set.add(listener);
      documentListeners.set(type, set);
    },
  };
  vi.stubGlobal('window', {
    setTimeout: (fn: () => void, ms?: number) => setTimeout(fn, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    setInterval: (fn: () => void, ms?: number) => setInterval(fn, ms),
    addEventListener(type: string, listener: (event: unknown) => void) {
      const set = windowListeners.get(type) ?? new Set<(event: unknown) => void>();
      set.add(listener);
      windowListeners.set(type, set);
    },
  });
  vi.stubGlobal('document', doc);
  return {
    doc,
    fireWindow(type: string, event: unknown = {}) {
      windowListeners.get(type)?.forEach((listener) => listener(event));
    },
  };
}

describe('云同步自动化', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('本地改动后无需点击自动防抖同步', async () => {
    const { app, cloud } = await loadModules();
    installBrowserEnv();
    app.actions.completeOnboarding({ nickname: '自动', weeklyGoal: 4, focusSports: ['run'] });
    const mock = installGitHubMock(null);
    await cloud.configureCloud(TARGET);
    cloud.startCloudSync();

    app.actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    expect(cloud.getCloudStatus().pending).toBe(true);
    expect(mock.putBodies).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(2000);
    await flushPromises();
    expect(mock.putBodies).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(600);
    await flushPromises();
    expect(mock.putBodies).toHaveLength(2);
    expect(cloud.getCloudStatus().pending).toBe(false);
  });

  test('页面常驻时每分钟自动拉取其他设备的改动', async () => {
    const { app, cloud } = await loadModules();
    const env = installBrowserEnv();
    app.actions.completeOnboarding({ nickname: '本机', weeklyGoal: 4, focusSports: ['run'] });
    const mock = installGitHubMock(null);
    await cloud.configureCloud(TARGET);
    cloud.startCloudSync();
    await vi.advanceTimersByTimeAsync(1000);
    await flushPromises();
    expect(mock.getCount()).toBe(2);

    const state = app.getAppState();
    const remoteWorkout: Workout = {
      id: 'other-device-1',
      sport: 'swim',
      date: '2026-12-01',
      distanceKm: 1.5,
      durationMin: 40,
      stroke: '自由泳',
      mood: 'push',
      createdAt: 1000,
      updatedAt: 1000,
    };
    const envelope = buildEnvelope({
      profile: state.profile,
      profileUpdatedAt: state.profileUpdatedAt,
      workouts: [remoteWorkout],
      deletions: {},
      account: state.account,
    });
    mock.file = { sha: 'remote-sha', text: envelopeToJson(envelope) };

    // 页面不可见时不轮询
    env.doc.visibilityState = 'hidden';
    await vi.advanceTimersByTimeAsync(60000);
    await flushPromises();
    expect(mock.getCount()).toBe(2);
    expect(app.getAppState().workouts).toHaveLength(0);

    // 页面可见时定时器拉取合并
    env.doc.visibilityState = 'visible';
    await vi.advanceTimersByTimeAsync(60000);
    await flushPromises();
    expect(app.getAppState().workouts.map((w) => w.id)).toEqual(['other-device-1']);
  });

  test('自动同步失败后按退避自动重试', async () => {
    const { app, cloud } = await loadModules();
    installBrowserEnv();
    app.actions.completeOnboarding({ nickname: '重试', weeklyGoal: 4, focusSports: ['run'] });
    const mock = installGitHubMock(null);
    await cloud.configureCloud(TARGET);
    cloud.startCloudSync();
    await vi.advanceTimersByTimeAsync(1000);
    await flushPromises();

    mock.onPut = () => 500;
    app.actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    await vi.advanceTimersByTimeAsync(2500);
    await flushPromises();
    expect(cloud.getCloudStatus().error).toContain('500');
    expect(mock.putBodies).toHaveLength(1);

    mock.onPut = undefined;
    await vi.advanceTimersByTimeAsync(15000);
    await flushPromises();
    expect(cloud.getCloudStatus().error).toBeNull();
    expect(mock.putBodies).toHaveLength(2);
  });

  test('窗口重新聚焦时自动拉取合并', async () => {
    const { app, cloud } = await loadModules();
    const env = installBrowserEnv();
    app.actions.completeOnboarding({ nickname: '聚焦', weeklyGoal: 4, focusSports: ['run'] });
    const mock = installGitHubMock(null);
    await cloud.configureCloud(TARGET);
    cloud.startCloudSync();
    await vi.advanceTimersByTimeAsync(1000);
    await flushPromises();
    const before = mock.getCount();

    env.fireWindow('focus');
    await vi.advanceTimersByTimeAsync(500);
    await flushPromises();
    expect(mock.getCount()).toBe(before + 1);
  });

  test('凭证失效等不可恢复错误不会盲目重试', async () => {
    const { app, cloud } = await loadModules();
    installBrowserEnv();
    app.actions.completeOnboarding({ nickname: '凭据', weeklyGoal: 4, focusSports: ['run'] });
    const mock = installGitHubMock(null);
    await cloud.configureCloud(TARGET);
    cloud.startCloudSync();
    await vi.advanceTimersByTimeAsync(1000);
    await flushPromises();

    mock.onPut = () => 401;
    app.actions.addWorkout({
      sport: 'run',
      date: todayKey(),
      distanceKm: 5,
      durationMin: 30,
      mood: 'good',
    });
    await vi.advanceTimersByTimeAsync(2500);
    await flushPromises();
    expect(cloud.getCloudStatus().error).toContain('Token 无效');
    const getsAfterFailure = mock.getCount();

    await vi.advanceTimersByTimeAsync(20000);
    await flushPromises();
    expect(mock.getCount()).toBe(getsAfterFailure);
  });
});
