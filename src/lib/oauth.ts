/**
 * GitHub 账号登录（OAuth Web Flow）客户端工具。
 * 授权码由自建的 OAuth 代理（worker/oauth-proxy.js）用 client_secret 换取 access_token，
 * 前端只接触一次性 code 与最终令牌。
 */
import { getOAuthConfig, type OAuthConfig } from './oauthConfig';
import type { AccountInfo } from '../types';

export const OAUTH_STATE_KEY = 'milemark-oauth-state-v1';
export const DEFAULT_SYNC_REPO = 'milemark-data';
export const DEFAULT_SYNC_PATH = 'milemark-state.json';

const AUTHORIZE_ENDPOINT = 'https://github.com/login/oauth/authorize';
const API_ROOT = 'https://api.github.com';

export class OAuthError extends Error {
  code: string;

  constructor(message: string, code = 'oauth_error') {
    super(message);
    this.name = 'OAuthError';
    this.code = code;
  }
}

function apiHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

export function createOAuthState(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function buildAuthorizeUrl(config: OAuthConfig, state: string): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    scope: 'repo',
    state,
    allow_signup: 'true',
  });
  return `${AUTHORIZE_ENDPOINT}?${params.toString()}`;
}

/** 跳转到 GitHub 授权页；state 写入 sessionStorage 用于回调校验 */
export function startGitHubLogin(): { ok: boolean; error?: string } {
  const config = getOAuthConfig();
  if (!config) {
    return { ok: false, error: '尚未配置 GitHub 一键登录，请使用 Fine-grained Token 方式连接' };
  }
  try {
    const state = createOAuthState();
    sessionStorage.setItem(OAUTH_STATE_KEY, state);
    window.location.assign(buildAuthorizeUrl(config, state));
    return { ok: true };
  } catch {
    return { ok: false, error: '无法发起 GitHub 授权，请检查浏览器设置后重试' };
  }
}

function mapExchangeError(error: string, description?: string): string {
  switch (error) {
    case 'bad_verification_code':
      return 'GitHub 授权码无效或已过期，请重新登录';
    case 'access_denied':
      return '已取消 GitHub 授权';
    case 'redirect_uri_mismatch':
      return 'OAuth App 回调地址与当前站点不一致，请检查配置';
    case 'incorrect_client_credentials':
    case 'proxy_not_configured':
      return 'OAuth 配置有误，请检查 Client ID 与代理密钥';
    case 'origin_not_allowed':
      return '当前站点未被 OAuth 代理允许，请检查 ALLOWED_ORIGINS 配置';
    case 'github_unreachable':
      return 'OAuth 代理无法连接 GitHub，请稍后重试';
    default:
      return description ? `GitHub 授权失败：${description}` : 'GitHub 授权失败，请稍后重试';
  }
}

interface ExchangePayload {
  access_token?: unknown;
  scope?: unknown;
  token_type?: unknown;
  error?: unknown;
  error_description?: unknown;
}

/** 通过 OAuth 代理把一次性授权码换成 access_token */
export async function exchangeOAuthCode(
  config: OAuthConfig,
  code: string,
): Promise<{ accessToken: string; scope: string }> {
  let res: Response;
  try {
    res = await fetch(`${config.proxyUrl}/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, redirect_uri: config.redirectUri }),
    });
  } catch {
    throw new OAuthError('无法连接 GitHub 登录代理，请检查网络后重试', 'network');
  }

  let data: ExchangePayload;
  try {
    data = (await res.json()) as ExchangePayload;
  } catch {
    throw new OAuthError('登录代理返回异常，请稍后重试', 'bad_response');
  }

  if (!res.ok || typeof data.error === 'string') {
    const error = typeof data.error === 'string' ? data.error : '';
    const description =
      typeof data.error_description === 'string' ? data.error_description : undefined;
    throw new OAuthError(mapExchangeError(error, description), error || 'proxy_error');
  }
  if (typeof data.access_token !== 'string' || !data.access_token) {
    throw new OAuthError('登录代理未返回访问令牌，请重试', 'no_token');
  }
  return {
    accessToken: data.access_token,
    scope: typeof data.scope === 'string' ? data.scope : '',
  };
}

export interface GitHubAccount {
  id: number | null;
  login: string;
  name: string | null;
  avatarUrl: string | null;
}

export async function fetchGitHubAccount(token: string): Promise<GitHubAccount> {
  let res: Response;
  try {
    res = await fetch(`${API_ROOT}/user`, { headers: apiHeaders(token) });
  } catch {
    throw new OAuthError('网络错误：无法读取 GitHub 账号信息', 'network');
  }
  if (res.status === 401) {
    throw new OAuthError('GitHub 登录凭证无效或已过期，请重新登录', 'unauthorized');
  }
  if (!res.ok) {
    throw new OAuthError(`读取 GitHub 账号信息失败（${res.status}）`, 'api_error');
  }
  let data: { id?: unknown; login?: unknown; name?: unknown; avatar_url?: unknown };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    throw new OAuthError('GitHub 返回的账号信息异常', 'bad_response');
  }
  if (typeof data.login !== 'string' || !data.login) {
    throw new OAuthError('GitHub 返回的账号信息异常', 'bad_response');
  }
  return {
    id: typeof data.id === 'number' && Number.isFinite(data.id) && data.id > 0 ? data.id : null,
    login: data.login,
    name: typeof data.name === 'string' ? data.name : null,
    avatarUrl: typeof data.avatar_url === 'string' ? data.avatar_url : null,
  };
}

/** 把 GitHub 账号信息转为随云端同步的账号档案 */
export function accountFromGitHub(
  account: GitHubAccount,
  updatedAt = Date.now(),
): AccountInfo {
  const info: AccountInfo = {
    provider: 'github',
    id: account.id,
    login: account.login,
    updatedAt,
  };
  if (account.name) info.name = account.name;
  if (account.avatarUrl) info.avatarUrl = account.avatarUrl;
  return info;
}

export interface SyncRepoTarget {
  owner: string;
  repo: string;
  branch: string;
  created: boolean;
}

interface RepoPayload {
  private?: unknown;
  default_branch?: unknown;
}

function parseRepo(owner: string, repo: string, data: RepoPayload, created: boolean): SyncRepoTarget {
  if (data.private === false) {
    throw new OAuthError(
      `仓库 ${repo} 是公开仓库，为保护训练数据，请将其设为私有或重命名后重试`,
      'repo_not_private',
    );
  }
  return {
    owner,
    repo,
    branch:
      typeof data.default_branch === 'string' && data.default_branch ? data.default_branch : 'main',
    created,
  };
}

/** 查找用户的同步私有仓库；不存在时自动创建（含初始提交，保证分支可用） */
export async function ensureSyncRepo(
  token: string,
  owner: string,
  repo = DEFAULT_SYNC_REPO,
): Promise<SyncRepoTarget> {
  const headers = apiHeaders(token);
  const repoUrl = `${API_ROOT}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  let res: Response;
  try {
    res = await fetch(repoUrl, { headers });
  } catch {
    throw new OAuthError('网络错误：无法检查同步仓库', 'network');
  }
  if (res.ok) {
    const data = (await res.json()) as RepoPayload;
    return parseRepo(owner, repo, data, false);
  }
  if (res.status === 403) {
    throw new OAuthError('GitHub 账号没有访问仓库的权限，请重新登录', 'forbidden');
  }
  if (res.status !== 404) {
    throw new OAuthError(`检查同步仓库失败（${res.status}）`, 'api_error');
  }

  let createRes: Response;
  try {
    createRes = await fetch(`${API_ROOT}/user/repos`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: repo,
        private: true,
        auto_init: true,
        description: 'MileMark 运动数据同步仓库（自动创建）',
      }),
    });
  } catch {
    throw new OAuthError('网络错误：无法创建同步仓库', 'network');
  }
  if (createRes.ok) {
    const data = (await createRes.json()) as RepoPayload;
    return parseRepo(owner, repo, data, true);
  }
  if (createRes.status === 422) {
    // 仓库可能刚被其他设备创建，重新读取一次
    const retry = await fetch(repoUrl, { headers }).catch(() => null);
    if (retry && retry.ok) {
      const data = (await retry.json()) as RepoPayload;
      return parseRepo(owner, repo, data, false);
    }
  }
  if (createRes.status === 403) {
    throw new OAuthError('GitHub 账号无权创建仓库，请确认授权范围包含 repo', 'forbidden');
  }
  throw new OAuthError(`创建私有仓库 ${repo} 失败（${createRes.status}）`, 'api_error');
}

export interface OAuthNotice {
  ok: boolean;
  text: string;
}

let queuedNotice: OAuthNotice | null = null;
const noticeListeners = new Set<(notice: OAuthNotice) => void>();

/** 发送登录结果提示；若界面尚未订阅则暂存，订阅后立即补发 */
export function emitOAuthNotice(notice: OAuthNotice): void {
  if (noticeListeners.size === 0) {
    queuedNotice = notice;
    return;
  }
  noticeListeners.forEach((listener) => listener(notice));
}

export function subscribeOAuthNotice(listener: (notice: OAuthNotice) => void): () => void {
  noticeListeners.add(listener);
  if (queuedNotice) {
    const notice = queuedNotice;
    queuedNotice = null;
    listener(notice);
  }
  return () => noticeListeners.delete(listener);
}
