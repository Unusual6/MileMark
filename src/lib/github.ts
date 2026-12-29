/** GitHub Contents API 客户端（浏览器直连，使用 Fine-grained Token 读写私有仓库） */

export interface CloudTarget {
  owner: string;
  repo: string;
  branch: string;
  path: string;
  token: string;
}

export class GitHubSyncError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = 'GitHubSyncError';
    this.status = status;
  }
}

const API_ROOT = 'https://api.github.com';

const NETWORK_ERROR = '网络错误：无法连接 GitHub，请检查网络后重试';

function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

function encodePath(path: string): string {
  return path
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
}

function repoUrl(target: CloudTarget): string {
  return `${API_ROOT}/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`;
}

export function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function decodeBase64Utf8(base64: string): string {
  const binary = atob(base64.replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function toGitHubError(res: Response): Promise<GitHubSyncError> {
  const status = res.status;
  let detail = '';
  try {
    const body = (await res.json()) as { message?: string };
    if (body && typeof body.message === 'string') detail = body.message;
  } catch {
    // 忽略非 JSON 响应体
  }
  if (status === 401) return new GitHubSyncError('Token 无效或已过期，请重新生成', status);
  if (status === 403) {
    if (res.headers.get('x-ratelimit-remaining') === '0') {
      return new GitHubSyncError('GitHub API 请求过于频繁，请稍后再试', status);
    }
    return new GitHubSyncError(
      '没有权限：请确认 Token 已授权该仓库，且 Contents 权限为 Read and write',
      status,
    );
  }
  if (status === 404) {
    return new GitHubSyncError('找不到仓库或分支：请确认用户名、仓库名、分支正确，且 Token 已授权该私有仓库', status);
  }
  if (status === 409) return new GitHubSyncError('云端文件已被其他设备更新，请重试', status);
  if (status === 422) {
    return new GitHubSyncError('分支不存在或数据校验失败，请检查分支名（如 main）', status);
  }
  return new GitHubSyncError(`GitHub 返回错误（${status}）${detail ? `：${detail}` : ''}`, status);
}

async function rawFetch(target: CloudTarget, url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      headers: {
        ...authHeaders(target.token),
        ...(init?.headers as Record<string, string> | undefined),
      },
    });
  } catch {
    throw new GitHubSyncError(NETWORK_ERROR);
  }
}

async function verifyRepoAndBranch(target: CloudTarget): Promise<void> {
  const repoRes = await rawFetch(target, repoUrl(target));
  if (repoRes.status === 404) {
    throw new GitHubSyncError('找不到私有仓库：请确认用户名、仓库名正确，且 Token 已授权该仓库', 404);
  }
  if (!repoRes.ok) throw await toGitHubError(repoRes);

  const branchRes = await rawFetch(
    target,
    `${repoUrl(target)}/branches/${encodeURIComponent(target.branch)}`,
  );
  if (branchRes.status === 404) {
    throw new GitHubSyncError(
      `仓库中找不到分支「${target.branch}」：请检查分支名，并确认仓库已用 README 初始化`,
      404,
    );
  }
  if (!branchRes.ok) throw await toGitHubError(branchRes);
}

/** 读取云端 JSON 文件；文件尚未创建时返回 null（同时校验仓库与分支可访问） */
export async function fetchCloudFile(
  target: CloudTarget,
): Promise<{ sha: string; text: string } | null> {
  const url = `${repoUrl(target)}/contents/${encodePath(target.path)}?ref=${encodeURIComponent(target.branch)}`;
  const res = await rawFetch(target, url);
  if (res.status === 404) {
    await verifyRepoAndBranch(target);
    return null;
  }
  if (!res.ok) throw await toGitHubError(res);
  const data = (await res.json()) as { sha?: unknown; content?: unknown; encoding?: unknown };
  if (typeof data.sha !== 'string' || typeof data.content !== 'string') {
    throw new GitHubSyncError('云端文件读取失败：返回格式异常');
  }
  return { sha: data.sha, text: decodeBase64Utf8(data.content) };
}

/** 创建或更新云端 JSON 文件；sha 为已有文件的版本号，新建时传 null */
export async function putCloudFile(
  target: CloudTarget,
  text: string,
  sha: string | null,
  message: string,
): Promise<string> {
  const url = `${repoUrl(target)}/contents/${encodePath(target.path)}`;
  const body: Record<string, string> = {
    message,
    content: encodeBase64Utf8(text),
    branch: target.branch,
  };
  if (sha) body.sha = sha;
  const res = await rawFetch(target, url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await toGitHubError(res);
  const data = (await res.json()) as { content?: { sha?: unknown } };
  return typeof data.content?.sha === 'string' ? data.content.sha : (sha ?? '');
}
