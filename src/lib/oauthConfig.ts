/** GitHub 账号登录（OAuth）配置：Client ID 与 OAuth 代理地址，均不含敏感信息 */

export interface OAuthConfig {
  clientId: string;
  proxyUrl: string;
  redirectUri: string;
}

/**
 * 默认配置对应线上 OAuth App 与 Cloudflare Worker 代理，开箱即用；
 * 也可通过构建环境变量 VITE_GITHUB_CLIENT_ID / VITE_OAUTH_PROXY_URL 覆盖。
 * 将环境变量显式设为空字符串可关闭一键登录（回退到 Token 方式）。
 * 部署步骤见 worker/README.md。
 */
const DEFAULT_CLIENT_ID = 'Ov23liHtEMKmMj6F3Snl';
const DEFAULT_PROXY_URL = 'https://milemark-oauth.pingfan-eb0.workers.dev';

/** 读取环境变量：未设置返回 undefined，显式置空返回空字符串 */
function envValue(key: string): string | undefined {
  const value: unknown = import.meta.env[key];
  return typeof value === 'string' ? value.trim() : undefined;
}

export function getOAuthConfig(): OAuthConfig | null {
  if (typeof window === 'undefined') return null;
  const envClientId = envValue('VITE_GITHUB_CLIENT_ID');
  const envProxyUrl = envValue('VITE_OAUTH_PROXY_URL');
  const clientId = envClientId === undefined ? DEFAULT_CLIENT_ID : envClientId;
  const proxyUrl = (envProxyUrl === undefined ? DEFAULT_PROXY_URL : envProxyUrl).replace(/\/+$/, '');
  if (!clientId || !proxyUrl) return null;
  return {
    clientId,
    proxyUrl,
    redirectUri: `${window.location.origin}${window.location.pathname}`,
  };
}

export function isGitHubLoginAvailable(): boolean {
  return getOAuthConfig() !== null;
}
