import {
  DEFAULT_SYNC_PATH,
  DEFAULT_SYNC_REPO,
  OAUTH_STATE_KEY,
  accountFromGitHub,
  emitOAuthNotice,
  ensureSyncRepo,
  exchangeOAuthCode,
  fetchGitHubAccount,
} from '../lib/oauth';
import { getOAuthConfig } from '../lib/oauthConfig';
import { connectWithOAuth, setAuthenticating } from './cloudSync';
import { actions } from './useAppState';

function cleanCallbackUrl(): void {
  const url = new URL(window.location.href);
  for (const key of ['code', 'state', 'error', 'error_description', 'error_uri']) {
    url.searchParams.delete(key);
  }
  const cleaned = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(null, '', cleaned || '/');
}

/**
 * 处理 GitHub 授权回调（?code=...&state=...）：
 * 换令牌 → 读取账号 → 自动创建/复用私有仓库 → 合并同步。
 * 非回调页面直接返回。
 */
export async function completeGitHubLogin(): Promise<void> {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const error = url.searchParams.get('error');
  const errorDescription = url.searchParams.get('error_description');
  if (!code && !error) return;

  // 先清理地址栏一次性参数，避免刷新或分享链接时重复触发
  cleanCallbackUrl();

  if (error) {
    emitOAuthNotice({
      ok: false,
      text:
        error === 'access_denied'
          ? '已取消 GitHub 授权'
          : `GitHub 授权失败：${errorDescription || error}`,
    });
    return;
  }

  const config = getOAuthConfig();
  if (!config) {
    emitOAuthNotice({
      ok: false,
      text: '尚未配置 GitHub 一键登录，请使用 Fine-grained Token 连接',
    });
    return;
  }

  let expected: string | null = null;
  try {
    expected = sessionStorage.getItem(OAUTH_STATE_KEY);
    sessionStorage.removeItem(OAUTH_STATE_KEY);
  } catch {
    // sessionStorage 不可用时按校验失败处理
  }
  if (!state || !expected || state !== expected) {
    emitOAuthNotice({ ok: false, text: 'GitHub 登录校验失败，请重新登录' });
    return;
  }

  setAuthenticating(true);
  try {
    const { accessToken } = await exchangeOAuthCode(config, code as string);
    const account = await fetchGitHubAccount(accessToken);
    // 先写入账号信息（用户 ID 与头像），首次同步时会一并上传到云端
    actions.setAccount(accountFromGitHub(account));
    const repo = await ensureSyncRepo(accessToken, account.login, DEFAULT_SYNC_REPO);
    const result = await connectWithOAuth({
      owner: account.login,
      repo: repo.repo,
      branch: repo.branch,
      path: DEFAULT_SYNC_PATH,
      token: accessToken,
    });
    if (result.ok) {
      emitOAuthNotice({
        ok: true,
        text: repo.created
          ? `已登录 @${account.login}，已创建私有仓库并开启云同步`
          : `已登录 @${account.login}，云同步已开启`,
      });
    } else {
      emitOAuthNotice({
        ok: false,
        text: `已登录 @${account.login}，但首次同步失败：${result.error ?? '请稍后重试'}`,
      });
    }
  } catch (err) {
    const text = err instanceof Error && err.message ? err.message : 'GitHub 登录失败，请重试';
    emitOAuthNotice({ ok: false, text });
  } finally {
    setAuthenticating(false);
  }
}
