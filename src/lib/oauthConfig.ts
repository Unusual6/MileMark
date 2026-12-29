/** GitHub 账号登录（OAuth）配置：Client ID 与 OAuth 代理地址，均不含敏感信息 */

export interface OAuthConfig {
  clientId: string;
  proxyUrl: string;
  redirectUri: string;
}

/**
 * 部署后在此填入 GitHub OAuth App 的 Client ID 与 Cloudflare Worker 代理地址；
 * 也可通过构建环境变量 VITE_GITHUB_CLIENT_ID / VITE_OAUTH_PROXY_URL 覆盖。
 * 部署步骤见 worker/README.md。
 */
const DEFAULT_CLIENT_ID = 'Ov23liHtEMKmMj6F3Snl';
const DEFAULT_PROXY_URL = '';

function envValue(key: string): string {
  const value: unknown = import.meta.env[key];
  return typeof value === 'string' ? value.trim() : '';
}

export function getOAuthConfig(): OAuthConfig | null {
  if (typeof window === 'undefined') return null;
  const clientId = envValue('VITE_GITHUB_CLIENT_ID') || DEFAULT_CLIENT_ID;
  const proxyUrl = (envValue('VITE_OAUTH_PROXY_URL') || DEFAULT_PROXY_URL).replace(/\/+$/, '');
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
