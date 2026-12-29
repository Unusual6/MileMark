import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { OAuthNotice } from '../lib/oauth';
import type { CloudEnvelope } from '../lib/sync';
import { decodeBase64Utf8 } from '../lib/github';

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
}

interface MockOptions {
  existingRepo?: { private: boolean; default_branch?: string } | null;
  /** 非 0 时 PUT 同步文件返回该状态码 */
  putFailure?: number;
  /** 非 0 时 GET /user 返回该状态码 */
  userFailure?: number;
  exchangeResponse?: { status: number; body: unknown };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubBrowser(href: string) {
  const url = new URL(href);
  const location = { href, origin: url.origin, pathname: url.pathname };
  const replaceState = vi.fn((_data: unknown, _title: string, next: string) => {
    location.href = new URL(next, url.origin).href;
  });
  vi.stubGlobal('window', { location, history: { replaceState } });
  return { location, replaceState };
}

function installFetchMock(options: MockOptions = {}) {
  const calls: Array<{ url: string; method: string }> = [];
  const repoCreates: Array<Record<string, unknown>> = [];
  const putBodies: Array<Record<string, string>> = [];
  let repoExists = Boolean(options.existingRepo);

  const handler = vi.fn(async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const method = (init.method ?? 'GET').toUpperCase();
    const path = url.pathname;
    calls.push({ url: input, method });

    // OAuth 代理
    if (method === 'POST' && url.origin === 'https://oauth-proxy.example' && path === '/exchange') {
      if (options.exchangeResponse) {
        return jsonResponse(options.exchangeResponse.body, options.exchangeResponse.status);
      }
      return jsonResponse({ access_token: 'gho_test_token', token_type: 'bearer', scope: 'repo' });
    }

    // GitHub API
    if (method === 'GET' && path === '/user') {
      if (options.userFailure) {
        return jsonResponse({ message: 'boom' }, options.userFailure);
      }
      return jsonResponse({
        id: 583231,
        login: 'octocat',
        name: 'The Octocat',
        avatar_url: 'https://img.example/octo.png',
      });
    }

    if (method === 'GET' && path === '/repos/octocat/milemark-data') {
      if (options.existingRepo) return jsonResponse(options.existingRepo);
      if (repoExists) return jsonResponse({ private: true, default_branch: 'main' });
      return jsonResponse({ message: 'Not Found' }, 404);
    }

    if (method === 'POST' && path === '/user/repos') {
      repoCreates.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      repoExists = true;
      return jsonResponse({ private: true, default_branch: 'main' }, 201);
    }

    if (method === 'GET' && path.startsWith('/repos/octocat/milemark-data/branches/')) {
      return jsonResponse({ name: decodeURIComponent(path.split('/').pop() ?? '') });
    }

    if (path === '/repos/octocat/milemark-data/contents/milemark-state.json') {
      if (method === 'GET') return jsonResponse({ message: 'Not Found' }, 404);
      if (method === 'PUT') {
        const body = JSON.parse(String(init.body)) as Record<string, string>;
        if (options.putFailure) return jsonResponse({ message: 'boom' }, options.putFailure);
        putBodies.push(body);
        return jsonResponse({ content: { sha: 'sha-1' } }, 201);
      }
    }

    return jsonResponse({ message: 'unexpected request' }, 500);
  });

  vi.stubGlobal('fetch', handler);
  return { handler, calls, repoCreates, putBodies };
}

const STATE_KEY = 'milemark-oauth-state-v1';
const CALLBACK_HREF =
  'https://unusual6.github.io/MileMark/?code=auth-code-123&state=state-ok&from=share';

let storage: MemoryStorage;
let session: MemoryStorage;

async function setupModules() {
  const oauth = await import('../lib/oauth');
  const login = await import('./githubLogin');
  const app = await import('./useAppState');
  const notices: OAuthNotice[] = [];
  oauth.subscribeOAuthNotice((notice) => notices.push(notice));
  return { oauth, login, app, notices };
}

function readConfig(): Record<string, unknown> | null {
  const text = storage.getItem('milemark-cloud-v1');
  return text ? (JSON.parse(text) as Record<string, unknown>) : null;
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_GITHUB_CLIENT_ID', 'Iv1_test');
  vi.stubEnv('VITE_OAUTH_PROXY_URL', 'https://oauth-proxy.example');
  storage = new MemoryStorage();
  session = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('sessionStorage', session);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('GitHub 登录回调处理', () => {
  test('完整流程：换码 → 读取账号 → 自动创建私有仓库 → 同步并保存 OAuth 配置', async () => {
    const { replaceState } = stubBrowser(CALLBACK_HREF);
    session.setItem(STATE_KEY, 'state-ok');
    const mock = installFetchMock();
    const { login, notices, app } = await setupModules();

    await login.completeGitHubLogin();

    // 地址栏一次性参数已清理，其它参数保留
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(replaceState.mock.calls[0][2]).toBe('/MileMark/?from=share');
    expect(session.getItem(STATE_KEY)).toBeNull();

    // 调用顺序：代理换码 → 当前账号 → 查询仓库(404) → 创建仓库
    expect(mock.calls.slice(0, 4).map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual([
      'POST /exchange',
      'GET /user',
      'GET /repos/octocat/milemark-data',
      'POST /user/repos',
    ]);
    expect(mock.repoCreates).toHaveLength(1);
    expect(mock.repoCreates[0]).toMatchObject({
      name: 'milemark-data',
      private: true,
      auto_init: true,
    });
    expect(mock.putBodies).toHaveLength(1);
    const envelope = JSON.parse(decodeBase64Utf8(mock.putBodies[0].content)) as CloudEnvelope;
    expect(envelope.app).toBe('MileMark');
    // 账号 ID 与头像写入本机并随首次同步上传到云端
    expect(envelope.account).toMatchObject({
      provider: 'github',
      id: 583231,
      login: 'octocat',
      name: 'The Octocat',
      avatarUrl: 'https://img.example/octo.png',
    });
    expect(typeof envelope.account?.updatedAt).toBe('number');
    expect(app.getAppState().account).toEqual(envelope.account);

    const config = readConfig();
    expect(config).toMatchObject({
      owner: 'octocat',
      repo: 'milemark-data',
      branch: 'main',
      path: 'milemark-state.json',
      token: 'gho_test_token',
      auth: 'oauth',
    });
    expect(typeof config?.lastSyncAt).toBe('number');

    expect(notices).toEqual([
      { ok: true, text: '已登录 @octocat，已创建私有仓库并开启云同步' },
    ]);
  });

  test('复用已存在的私有仓库并使用其默认分支', async () => {
    stubBrowser(CALLBACK_HREF);
    session.setItem(STATE_KEY, 'state-ok');
    const mock = installFetchMock({
      existingRepo: { private: true, default_branch: 'trunk' },
    });
    const { login, notices } = await setupModules();

    await login.completeGitHubLogin();

    expect(mock.repoCreates).toHaveLength(0);
    expect(mock.putBodies).toHaveLength(1);
    expect(mock.putBodies[0].branch).toBe('trunk');
    expect(readConfig()).toMatchObject({ branch: 'trunk', auth: 'oauth' });
    expect(notices).toEqual([{ ok: true, text: '已登录 @octocat，云同步已开启' }]);
  });

  test('state 不匹配时拒绝登录且不发起网络请求', async () => {
    const { replaceState } = stubBrowser(CALLBACK_HREF);
    session.setItem(STATE_KEY, 'other-state');
    const mock = installFetchMock();
    const { login, notices } = await setupModules();

    await login.completeGitHubLogin();

    expect(notices).toEqual([{ ok: false, text: 'GitHub 登录校验失败，请重新登录' }]);
    expect(mock.handler).not.toHaveBeenCalled();
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(session.getItem(STATE_KEY)).toBeNull();
    expect(readConfig()).toBeNull();
  });

  test('用户取消授权时提示已取消', async () => {
    stubBrowser(
      'https://unusual6.github.io/MileMark/?error=access_denied&error_description=denied',
    );
    const mock = installFetchMock();
    const { login, notices } = await setupModules();

    await login.completeGitHubLogin();

    expect(notices).toEqual([{ ok: false, text: '已取消 GitHub 授权' }]);
    expect(mock.handler).not.toHaveBeenCalled();
    expect(readConfig()).toBeNull();
  });

  test('其它授权错误透传描述', async () => {
    stubBrowser(
      'https://unusual6.github.io/MileMark/?error=redirect_uri_mismatch&error_description=bad+uri',
    );
    installFetchMock();
    const { login, notices } = await setupModules();

    await login.completeGitHubLogin();

    expect(notices).toEqual([{ ok: false, text: 'GitHub 授权失败：bad uri' }]);
  });

  test('非回调页面不做任何处理', async () => {
    const { replaceState } = stubBrowser('https://unusual6.github.io/MileMark/');
    const mock = installFetchMock();
    const { login, notices } = await setupModules();

    await login.completeGitHubLogin();

    expect(notices).toEqual([]);
    expect(replaceState).not.toHaveBeenCalled();
    expect(mock.handler).not.toHaveBeenCalled();
  });

  test('未配置 OAuth 时提示改用 Token', async () => {
    stubBrowser(CALLBACK_HREF);
    session.setItem(STATE_KEY, 'state-ok');
    vi.stubEnv('VITE_GITHUB_CLIENT_ID', '');
    vi.stubEnv('VITE_OAUTH_PROXY_URL', '');
    const mock = installFetchMock();
    const { login, notices } = await setupModules();

    await login.completeGitHubLogin();

    expect(notices).toEqual([
      { ok: false, text: '尚未配置 GitHub 一键登录，请使用 Fine-grained Token 连接' },
    ]);
    expect(mock.handler).not.toHaveBeenCalled();
    expect(readConfig()).toBeNull();
  });

  test('授权码换取失败时提示错误且不保存配置', async () => {
    stubBrowser(CALLBACK_HREF);
    session.setItem(STATE_KEY, 'state-ok');
    const mock = installFetchMock({
      exchangeResponse: {
        status: 400,
        body: {
          error: 'bad_verification_code',
          error_description: 'The code passed is incorrect or expired.',
        },
      },
    });
    const { login, notices } = await setupModules();

    await login.completeGitHubLogin();

    expect(notices).toEqual([
      { ok: false, text: 'GitHub 授权码无效或已过期，请重新登录' },
    ]);
    expect(mock.calls.map((c) => new URL(c.url).pathname)).toEqual(['/exchange']);
    expect(readConfig()).toBeNull();
  });

  test('读取账号信息失败时中止登录并提示错误', async () => {
    stubBrowser(CALLBACK_HREF);
    session.setItem(STATE_KEY, 'state-ok');
    installFetchMock({ userFailure: 500 });
    const { login, notices, app } = await setupModules();

    await login.completeGitHubLogin();

    expect(notices).toEqual([
      { ok: false, text: expect.stringContaining('读取 GitHub 账号信息失败（500）') },
    ]);
    expect(app.getAppState().account).toBeNull();
    expect(readConfig()).toBeNull();
  });

  test('首次同步失败时保留 OAuth 配置并提示可稍后重试', async () => {
    stubBrowser(CALLBACK_HREF);
    session.setItem(STATE_KEY, 'state-ok');
    installFetchMock({ putFailure: 500 });
    const { login, notices } = await setupModules();

    await login.completeGitHubLogin();

    expect(notices).toHaveLength(1);
    expect(notices[0].ok).toBe(false);
    expect(notices[0].text).toContain('已登录 @octocat，但首次同步失败');
    expect(notices[0].text).toContain('GitHub 返回错误（500）');
    expect(readConfig()).toMatchObject({
      owner: 'octocat',
      repo: 'milemark-data',
      token: 'gho_test_token',
      auth: 'oauth',
    });
  });
});
