import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  OAUTH_STATE_KEY,
  OAuthError,
  accountFromGitHub,
  buildAuthorizeUrl,
  createOAuthState,
  ensureSyncRepo,
  exchangeOAuthCode,
  fetchGitHubAccount,
  startGitHubLogin,
} from './oauth';
import { getOAuthConfig, isGitHubLoginAvailable, type OAuthConfig } from './oauthConfig';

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

const config: OAuthConfig = {
  clientId: 'Iv1_test',
  proxyUrl: 'https://oauth-proxy.example',
  redirectUri: 'https://unusual6.github.io/MileMark/',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubWindow(assign: (url: string) => void = vi.fn()) {
  const location = {
    origin: 'https://unusual6.github.io',
    pathname: '/MileMark/',
    assign,
  };
  vi.stubGlobal('window', { location });
  return { location, assign };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('OAuth 配置', () => {
  test('环境变量显式置空时不可用', () => {
    stubWindow();
    vi.stubEnv('VITE_GITHUB_CLIENT_ID', '');
    vi.stubEnv('VITE_OAUTH_PROXY_URL', '');
    expect(getOAuthConfig()).toBeNull();
    expect(isGitHubLoginAvailable()).toBe(false);
  });

  test('未设置环境变量时使用内置默认配置', () => {
    stubWindow();
    vi.stubEnv('VITE_GITHUB_CLIENT_ID', undefined);
    vi.stubEnv('VITE_OAUTH_PROXY_URL', undefined);
    expect(getOAuthConfig()).toEqual({
      clientId: 'Ov23liHtEMKmMj6F3Snl',
      proxyUrl: 'https://milemark-oauth.pingfan-eb0.workers.dev',
      redirectUri: 'https://unusual6.github.io/MileMark/',
    });
    expect(isGitHubLoginAvailable()).toBe(true);
  });

  test('读取环境变量并生成当前页面回调地址', () => {
    stubWindow();
    vi.stubEnv('VITE_GITHUB_CLIENT_ID', '  Iv1_abc  ');
    vi.stubEnv('VITE_OAUTH_PROXY_URL', 'https://oauth-proxy.example/');
    expect(getOAuthConfig()).toEqual({
      clientId: 'Iv1_abc',
      proxyUrl: 'https://oauth-proxy.example',
      redirectUri: 'https://unusual6.github.io/MileMark/',
    });
    expect(isGitHubLoginAvailable()).toBe(true);
  });

  test('非浏览器环境返回 null', () => {
    vi.stubEnv('VITE_GITHUB_CLIENT_ID', 'Iv1_abc');
    vi.stubEnv('VITE_OAUTH_PROXY_URL', 'https://oauth-proxy.example');
    expect(getOAuthConfig()).toBeNull();
  });
});

describe('授权地址与 state', () => {
  test('createOAuthState 生成 32 位十六进制随机串', () => {
    const a = createOAuthState();
    const b = createOAuthState();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(b).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toBe(b);
  });

  test('buildAuthorizeUrl 携带 client_id、回调地址、repo 范围与 state', () => {
    const url = new URL(buildAuthorizeUrl(config, 'state-123'));
    expect(url.origin).toBe('https://github.com');
    expect(url.pathname).toBe('/login/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('Iv1_test');
    expect(url.searchParams.get('redirect_uri')).toBe('https://unusual6.github.io/MileMark/');
    expect(url.searchParams.get('scope')).toBe('repo');
    expect(url.searchParams.get('state')).toBe('state-123');
    expect(url.searchParams.get('allow_signup')).toBe('true');
  });
});

describe('startGitHubLogin', () => {
  test('未配置时返回错误提示且不跳转', () => {
    const { assign } = stubWindow();
    const storage = new MemoryStorage();
    vi.stubGlobal('sessionStorage', storage);
    vi.stubEnv('VITE_GITHUB_CLIENT_ID', '');
    vi.stubEnv('VITE_OAUTH_PROXY_URL', '');

    const res = startGitHubLogin();
    expect(res.ok).toBe(false);
    expect(res.error).toContain('尚未配置 GitHub 一键登录');
    expect(assign).not.toHaveBeenCalled();
    expect(storage.getItem(OAUTH_STATE_KEY)).toBeNull();
  });

  test('写入 state 后跳转至 GitHub 授权页', () => {
    const { assign } = stubWindow();
    const storage = new MemoryStorage();
    vi.stubGlobal('sessionStorage', storage);
    vi.stubEnv('VITE_GITHUB_CLIENT_ID', 'Iv1_test');
    vi.stubEnv('VITE_OAUTH_PROXY_URL', 'https://oauth-proxy.example');

    const res = startGitHubLogin();
    expect(res).toEqual({ ok: true });
    expect(assign).toHaveBeenCalledTimes(1);
    const target = new URL((assign as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as string);
    const state = storage.getItem(OAUTH_STATE_KEY);
    expect(state).toMatch(/^[0-9a-f]{32}$/);
    expect(target.searchParams.get('state')).toBe(state);
    expect(target.searchParams.get('scope')).toBe('repo');
    expect(target.searchParams.get('redirect_uri')).toBe('https://unusual6.github.io/MileMark/');
  });

  test('跳转失败时返回可读错误', () => {
    stubWindow(() => {
      throw new Error('Navigation blocked');
    });
    vi.stubGlobal('sessionStorage', new MemoryStorage());
    vi.stubEnv('VITE_GITHUB_CLIENT_ID', 'Iv1_test');
    vi.stubEnv('VITE_OAUTH_PROXY_URL', 'https://oauth-proxy.example');

    const res = startGitHubLogin();
    expect(res.ok).toBe(false);
    expect(res.error).toContain('无法发起 GitHub 授权');
  });
});

describe('exchangeOAuthCode', () => {
  test('向代理提交授权码与回调地址并返回令牌', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ access_token: 'gho_token', scope: 'repo', token_type: 'bearer' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await exchangeOAuthCode(config, 'one-time-code');
    expect(result).toEqual({ accessToken: 'gho_token', scope: 'repo' });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://oauth-proxy.example/exchange');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      code: 'one-time-code',
      redirect_uri: 'https://unusual6.github.io/MileMark/',
    });
  });

  const errorCases: Array<[string, string]> = [
    ['bad_verification_code', '授权码无效或已过期'],
    ['access_denied', '已取消 GitHub 授权'],
    ['redirect_uri_mismatch', '回调地址与当前站点不一致'],
    ['incorrect_client_credentials', 'OAuth 配置有误'],
    ['proxy_not_configured', 'OAuth 配置有误'],
    ['origin_not_allowed', '未被 OAuth 代理允许'],
    ['github_unreachable', '无法连接 GitHub'],
  ];

  test.each(errorCases)('代理错误 %s 映射为中文提示', async (error, expected) => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error }, 400)));
    const err = await exchangeOAuthCode(config, 'code').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(OAuthError);
    expect((err as OAuthError).code).toBe(error);
    expect((err as OAuthError).message).toContain(expected);
  });

  test('未知错误优先使用 GitHub 返回的描述', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({ error: 'github_error', error_description: 'Something odd' }, 502),
      ),
    );
    await expect(exchangeOAuthCode(config, 'code')).rejects.toMatchObject({
      message: 'GitHub 授权失败：Something odd',
    });

    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: 'github_error' }, 502)));
    await expect(exchangeOAuthCode(config, 'code')).rejects.toMatchObject({
      message: 'GitHub 授权失败，请稍后重试',
    });
  });

  test('无法连接代理时提示检查网络', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await expect(exchangeOAuthCode(config, 'code')).rejects.toMatchObject({
      code: 'network',
      message: expect.stringContaining('无法连接 GitHub 登录代理'),
    });
  });

  test('代理返回非 JSON 响应时报错', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('oops', { status: 502 })));
    await expect(exchangeOAuthCode(config, 'code')).rejects.toMatchObject({
      code: 'bad_response',
      message: expect.stringContaining('登录代理返回异常'),
    });
  });

  test('代理未返回 access_token 时报错', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ scope: 'repo' })));
    await expect(exchangeOAuthCode(config, 'code')).rejects.toMatchObject({
      code: 'no_token',
      message: expect.stringContaining('未返回访问令牌'),
    });
  });
});

describe('fetchGitHubAccount', () => {
  test('携带令牌读取当前账号（含用户 ID 与头像）', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        id: 583231,
        login: 'octocat',
        name: 'The Octocat',
        avatar_url: 'https://img/a.png',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const account = await fetchGitHubAccount('gho_token');
    expect(account).toEqual({
      id: 583231,
      login: 'octocat',
      name: 'The Octocat',
      avatarUrl: 'https://img/a.png',
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.github.com/user');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer gho_token');
  });

  test('字段缺省时返回 null', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ login: 'octocat' })));
    await expect(fetchGitHubAccount('gho_token')).resolves.toEqual({
      id: null,
      login: 'octocat',
      name: null,
      avatarUrl: null,
    });
  });

  test('非法用户 ID 归一为 null', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ id: 'abc', login: 'octocat' })));
    await expect(fetchGitHubAccount('gho_token')).resolves.toMatchObject({ id: null });
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ id: 0, login: 'octocat' })));
    await expect(fetchGitHubAccount('gho_token')).resolves.toMatchObject({ id: null });
  });

  test('401 提示凭证失效', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ message: 'Bad credentials' }, 401)));
    await expect(fetchGitHubAccount('bad')).rejects.toMatchObject({
      code: 'unauthorized',
      message: expect.stringContaining('登录凭证无效'),
    });
  });

  test('其它状态码与网络异常给出可读错误', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ message: 'boom' }, 500)));
    await expect(fetchGitHubAccount('gho_token')).rejects.toMatchObject({
      code: 'api_error',
      message: expect.stringContaining('（500）'),
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await expect(fetchGitHubAccount('gho_token')).rejects.toMatchObject({
      code: 'network',
      message: expect.stringContaining('网络错误'),
    });
  });

  test('响应缺少 login 时报错', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ name: 'No Login' })));
    await expect(fetchGitHubAccount('gho_token')).rejects.toMatchObject({
      code: 'bad_response',
    });
  });
});

describe('accountFromGitHub', () => {
  test('转换为随云端同步的账号档案', () => {
    expect(
      accountFromGitHub(
        {
          id: 583231,
          login: 'octocat',
          name: 'The Octocat',
          avatarUrl: 'https://img/a.png',
        },
        1234,
      ),
    ).toEqual({
      provider: 'github',
      id: 583231,
      login: 'octocat',
      name: 'The Octocat',
      avatarUrl: 'https://img/a.png',
      updatedAt: 1234,
    });
  });

  test('昵称与头像缺省时不写入对应字段', () => {
    const profile = accountFromGitHub(
      { id: null, login: 'octocat', name: null, avatarUrl: null },
      99,
    );
    expect(profile).toEqual({
      provider: 'github',
      id: null,
      login: 'octocat',
      updatedAt: 99,
    });
    expect(profile).not.toHaveProperty('name');
    expect(profile).not.toHaveProperty('avatarUrl');
  });
});

describe('ensureSyncRepo', () => {
  test('已存在私有仓库时直接复用并使用默认分支', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ private: true, default_branch: 'trunk' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const repo = await ensureSyncRepo('gho_token', 'octocat');
    expect(repo).toEqual({
      owner: 'octocat',
      repo: 'milemark-data',
      branch: 'trunk',
      created: false,
    });
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toBe('https://api.github.com/repos/octocat/milemark-data');
  });

  test('缺少 default_branch 时回退 main', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ private: true })));
    const repo = await ensureSyncRepo('gho_token', 'octocat');
    expect(repo.branch).toBe('main');
  });

  test('同名仓库是公开仓库时拒绝使用', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ private: false })));
    await expect(ensureSyncRepo('gho_token', 'octocat')).rejects.toMatchObject({
      code: 'repo_not_private',
      message: expect.stringContaining('公开仓库'),
    });
  });

  test('仓库不存在时自动创建私有仓库', async () => {
    const calls: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, init: RequestInit = {}) => {
        const url = new URL(input);
        const method = (init.method ?? 'GET').toUpperCase();
        calls.push({
          url: input,
          method,
          body: init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined,
        });
        if (method === 'GET' && /\/repos\/octocat\/milemark-data$/.test(url.pathname)) {
          return jsonResponse({ message: 'Not Found' }, 404);
        }
        if (method === 'POST' && url.pathname === '/user/repos') {
          return jsonResponse({ private: true, default_branch: 'main' }, 201);
        }
        return jsonResponse({ message: 'unexpected' }, 500);
      }),
    );

    const repo = await ensureSyncRepo('gho_token', 'octocat');
    expect(repo).toEqual({
      owner: 'octocat',
      repo: 'milemark-data',
      branch: 'main',
      created: true,
    });
    expect(calls).toHaveLength(2);
    expect(calls[1].method).toBe('POST');
    expect(calls[1].body).toMatchObject({
      name: 'milemark-data',
      private: true,
      auto_init: true,
    });
  });

  test('创建返回 422（已存在）时重新读取复用', async () => {
    let repoReads = 0;
    const fetchMock = vi.fn(async (input: string, init: RequestInit = {}) => {
      const url = new URL(input);
      const method = (init.method ?? 'GET').toUpperCase();
      if (method === 'GET' && url.pathname === '/repos/octocat/milemark-data') {
        repoReads += 1;
        if (repoReads === 1) return jsonResponse({ message: 'Not Found' }, 404);
        return jsonResponse({ private: true, default_branch: 'main' });
      }
      if (method === 'POST' && url.pathname === '/user/repos') {
        return jsonResponse({ message: 'name already exists' }, 422);
      }
      return jsonResponse({ message: 'unexpected' }, 500);
    });
    vi.stubGlobal('fetch', fetchMock);

    const repo = await ensureSyncRepo('gho_token', 'octocat');
    expect(repo.created).toBe(false);
    expect(repoReads).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  test('读取 403 提示权限不足', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ message: 'Forbidden' }, 403)));
    await expect(ensureSyncRepo('gho_token', 'octocat')).rejects.toMatchObject({
      code: 'forbidden',
      message: expect.stringContaining('没有访问仓库的权限'),
    });
  });

  test('创建 403 提示需要 repo 授权范围', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: string, init: RequestInit = {}) => {
        if ((init.method ?? 'GET') === 'POST') {
          return jsonResponse({ message: 'Resource not accessible' }, 403);
        }
        return jsonResponse({ message: 'Not Found' }, 404);
      }),
    );
    await expect(ensureSyncRepo('gho_token', 'octocat')).rejects.toMatchObject({
      code: 'forbidden',
      message: expect.stringContaining('repo'),
    });
  });

  test('其它状态码与网络异常给出可读错误', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ message: 'boom' }, 500)));
    await expect(ensureSyncRepo('gho_token', 'octocat')).rejects.toMatchObject({
      code: 'api_error',
      message: expect.stringContaining('检查同步仓库失败（500）'),
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await expect(ensureSyncRepo('gho_token', 'octocat')).rejects.toMatchObject({
      code: 'network',
      message: expect.stringContaining('无法检查同步仓库'),
    });
  });
});

describe('登录提示通知', () => {
  test('无订阅时暂存，订阅后补发一次，取消订阅后不再接收', async () => {
    vi.resetModules();
    const mod = await import('./oauth');
    const received: string[] = [];

    mod.emitOAuthNotice({ ok: false, text: '第一条' });
    const unsubscribe = mod.subscribeOAuthNotice((notice) => received.push(notice.text));
    expect(received).toEqual(['第一条']);

    mod.emitOAuthNotice({ ok: true, text: '第二条' });
    expect(received).toEqual(['第一条', '第二条']);

    unsubscribe();
    mod.emitOAuthNotice({ ok: true, text: '第三条' });
    expect(received).toEqual(['第一条', '第二条']);
  });
});
