import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  GitHubSyncError,
  decodeBase64Utf8,
  encodeBase64Utf8,
  fetchCloudFile,
  putCloudFile,
  type CloudTarget,
} from './github';

const target: CloudTarget = {
  owner: 'Unusual6',
  repo: 'milemark-data',
  branch: 'main',
  path: 'data/milemark-state.json',
  token: 'github_pat_test',
};

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('base64 UTF-8 编解码', () => {
  test('中文、emoji 与换行可无损往返', () => {
    const text = 'MileMark 滑雪 🎿\n{"nickname":"运动者"}';
    expect(decodeBase64Utf8(encodeBase64Utf8(text))).toBe(text);
  });

  test('解码时忽略 GitHub 返回的换行', () => {
    const encoded = encodeBase64Utf8('你好 MileMark');
    const wrapped = `${encoded.slice(0, 4)}\n${encoded.slice(4)}\n`;
    expect(decodeBase64Utf8(wrapped)).toBe('你好 MileMark');
  });
});

describe('fetchCloudFile', () => {
  test('读取文件并解码内容，携带鉴权请求头', async () => {
    const text = JSON.stringify({ app: 'MileMark', workouts: [] });
    const fetchMock = vi.fn(async () =>
      jsonResponse({ sha: 'abc123', content: encodeBase64Utf8(text), encoding: 'base64' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const file = await fetchCloudFile(target);
    expect(file).toEqual({ sha: 'abc123', text });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      'https://api.github.com/repos/Unusual6/milemark-data/contents/data/milemark-state.json?ref=main',
    );
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer github_pat_test');
    expect(headers.Accept).toBe('application/vnd.github+json');
  });

  test('文件不存在但仓库和分支可访问时返回 null', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/contents/')) return jsonResponse({ message: 'Not Found' }, 404);
      if (url.endsWith('/branches/main')) return jsonResponse({ name: 'main' });
      return jsonResponse({ full_name: 'Unusual6/milemark-data' });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchCloudFile(target)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  test('仓库找不到时给出私有仓库提示', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/contents/')) return jsonResponse({ message: 'Not Found' }, 404);
      return jsonResponse({ message: 'Not Found' }, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchCloudFile(target)).rejects.toMatchObject({
      name: 'GitHubSyncError',
      status: 404,
      message: expect.stringContaining('找不到私有仓库'),
    });
  });

  test('分支不存在时给出初始化提示', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/contents/')) return jsonResponse({ message: 'Not Found' }, 404);
      if (url.endsWith('/branches/main')) return jsonResponse({ message: 'Branch not found' }, 404);
      return jsonResponse({ full_name: 'Unusual6/milemark-data' });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchCloudFile(target)).rejects.toMatchObject({
      status: 404,
      message: expect.stringContaining('找不到分支'),
    });
  });

  test('401 提示 Token 无效', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ message: 'Bad credentials' }, 401)),
    );
    await expect(fetchCloudFile(target)).rejects.toMatchObject({
      status: 401,
      message: expect.stringContaining('Token 无效'),
    });
  });

  test('403 区分限流与权限不足', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({ message: 'API rate limit exceeded' }, 403, {
          'x-ratelimit-remaining': '0',
        }),
      ),
    );
    await expect(fetchCloudFile(target)).rejects.toMatchObject({
      status: 403,
      message: expect.stringContaining('请求过于频繁'),
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({ message: 'Resource not accessible by personal access token' }, 403),
      ),
    );
    await expect(fetchCloudFile(target)).rejects.toMatchObject({
      status: 403,
      message: expect.stringContaining('没有权限'),
    });
  });

  test('网络异常转换为中文网络错误', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await expect(fetchCloudFile(target)).rejects.toMatchObject({
      message: expect.stringContaining('网络错误'),
    });
  });
});

describe('putCloudFile', () => {
  test('携带 sha 更新文件并返回新版本号', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ content: { sha: 'new-sha' } }, 200),
    );
    vi.stubGlobal('fetch', fetchMock);

    const sha = await putCloudFile(target, '{"app":"MileMark"}', 'old-sha', 'sync: update');
    expect(sha).toBe('new-sha');

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      'https://api.github.com/repos/Unusual6/milemark-data/contents/data/milemark-state.json',
    );
    expect(init.method).toBe('PUT');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer github_pat_test');
    expect(headers['Content-Type']).toBe('application/json');
    const body = JSON.parse(String(init.body)) as Record<string, string>;
    expect(body.sha).toBe('old-sha');
    expect(body.branch).toBe('main');
    expect(body.message).toBe('sync: update');
    expect(decodeBase64Utf8(body.content)).toBe('{"app":"MileMark"}');
  });

  test('新建文件时不发送 sha', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ content: { sha: 'created-sha' } }, 201));
    vi.stubGlobal('fetch', fetchMock);

    await putCloudFile(target, '{}', null, 'sync: init');
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as Record<string, string>;
    expect('sha' in body).toBe(false);
  });

  test('冲突 409 抛出可重试错误', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ message: 'is at abc but expected def' }, 409)),
    );
    const err = await putCloudFile(target, '{}', 'def', 'sync').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GitHubSyncError);
    expect((err as GitHubSyncError).status).toBe(409);
    expect((err as GitHubSyncError).message).toContain('其他设备更新');
  });

  test('422 提示分支不存在或校验失败', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ message: 'Branch does not exist' }, 422)),
    );
    await expect(putCloudFile(target, '{}', null, 'sync')).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining('分支不存在'),
    });
  });
});
