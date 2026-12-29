import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  CloudCheck,
  CloudOff,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  LogIn,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { startGitHubLogin } from '../lib/oauth';
import { isGitHubLoginAvailable } from '../lib/oauthConfig';
import {
  configureCloud,
  disconnectCloud,
  formatSyncTime,
  syncNow,
  useCloudSync,
} from '../store/cloudSync';
import { useAppState } from '../store/useAppState';
import { Sheet, type ConfirmOptions } from './Sheet';

interface Props {
  onClose: () => void;
  askConfirm: (options: ConfirmOptions) => void;
  showToast: (text: string) => void;
}

export function CloudSyncSheet({ onClose, askConfirm, showToast }: Props) {
  const status = useCloudSync();
  const account = useAppState().account;
  const oauthEnabled = isGitHubLoginAvailable();
  const [owner, setOwner] = useState(status.target?.owner ?? '');
  const [repo, setRepo] = useState(status.target?.repo ?? 'milemark-data');
  const [branch, setBranch] = useState(status.target?.branch ?? 'main');
  const [path, setPath] = useState(status.target?.path ?? 'milemark-state.json');
  const [token, setToken] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [showTokenForm, setShowTokenForm] = useState(!oauthEnabled);
  const [connecting, setConnecting] = useState(false);
  const errorRef = useRef<HTMLDivElement | null>(null);
  const target = status.target;
  const oauthMode = status.authMode === 'oauth';
  const busy = status.syncing || status.authenticating || connecting;
  const tokenFormVisible = !oauthEnabled || showTokenForm;
  // 首次连接请求期间配置已写入但尚未完成同步，保持表单视图与「连接中…」按钮
  const connectedView = status.configured && !connecting;

  // 错误提示位于抽屉内容区顶部，表单滚到底部提交时自动滚回可见区域
  useEffect(() => {
    if (!formError) return;
    errorRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [formError]);

  function handleGitHubLogin() {
    if (busy) return;
    setFormError(null);
    setErrorField(null);
    const res = startGitHubLogin();
    if (!res.ok) setFormError(res.error ?? '无法发起 GitHub 登录');
  }

  async function handleConnect(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setFormError(null);
    setErrorField(null);
    setConnecting(true);
    try {
      const res = await configureCloud({ owner, repo, branch, path, token });
      if (res.ok) {
        setToken('');
        showToast('云同步已开启，数据已同步');
        onClose();
      } else {
        const message = res.error ?? '连接失败，请检查配置';
        setFormError(message);
        setErrorField(
          message.includes('用户名')
            ? 'owner'
            : message.includes('仓库名')
              ? 'repo'
              : message.includes('路径')
                ? 'path'
                : message.includes('Token')
                  ? 'token'
                  : null,
        );
      }
    } finally {
      setConnecting(false);
    }
  }

  async function handleSync() {
    if (busy) return;
    const res = await syncNow();
    showToast(res.ok ? '同步完成' : '同步失败，请查看错误提示');
  }

  function handleDisconnect() {
    askConfirm({
      title: '断开云同步？',
      message: oauthMode
        ? '本机会删除 GitHub 登录凭证并停止自动同步，本机与云端数据都会保留。如需撤销授权，可稍后到 GitHub 设置中移除 MileMark。'
        : '本机数据和云端文件都会保留，仅停止自动同步，并删除本机保存的 Token。',
      confirmText: '断开',
      danger: true,
      onConfirm: () => {
        disconnectCloud();
        showToast('已断开云同步');
        onClose();
      },
    });
  }

  const fileUrl = target
    ? `https://github.com/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/blob/${encodeURIComponent(target.branch)}/${target.path
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`
    : '';

  return (
    <Sheet
      onClose={onClose}
      title="云端同步"
      subtitle="备份到你自己的 GitHub 私有仓库"
      className="cloud-sheet"
      footer={
        connectedView ? (
          <div className="cloud-foot-actions">
            <button
              type="button"
              className="btn btn-danger-ghost"
              onClick={handleDisconnect}
              disabled={busy}
            >
              <CloudOff size={16} />
              断开
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSync}
              disabled={busy}
            >
              {status.syncing ? (
                <LoaderCircle size={17} className="spin" />
              ) : (
                <RefreshCw size={17} />
              )}
              {status.syncing ? '同步中…' : '立即同步'}
            </button>
          </div>
        ) : tokenFormVisible ? (
          <div className="cloud-foot-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              取消
            </button>
            <button
              type="submit"
              form="cloud-connect-form"
              className="btn btn-primary"
              disabled={busy}
            >
              {connecting || status.syncing ? (
                <LoaderCircle size={17} className="spin" />
              ) : (
                <CloudCheck size={17} />
              )}
              {connecting || status.syncing ? '连接中…' : '连接并同步'}
            </button>
          </div>
        ) : (
          <div className="cloud-foot-actions is-single">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              关闭
            </button>
          </div>
        )
      }
    >
      {connectedView ? (
        <div className="cloud-form">
          <div className="cloud-status-card">
            <div className="cloud-status-head">
              <span
                className={`cloud-dot ${
                  status.error ? 'is-error' : status.syncing ? 'is-syncing' : 'is-ok'
                }`}
                aria-hidden="true"
              />
              <strong>
                {status.syncing ? '正在同步…' : status.error ? '同步失败' : '云同步已开启'}
              </strong>
              <span className="cloud-status-time">
                {status.lastSyncAt ? formatSyncTime(status.lastSyncAt) : '尚未同步'}
              </span>
            </div>
            <dl className="cloud-meta">
              <div>
                <dt>登录方式</dt>
                <dd>
                  {oauthMode ? 'GitHub 账号授权' : 'Fine-grained Token'}
                  {account ? ` · @${account.login}${account.id ? ` (ID ${account.id})` : ''}` : ''}
                </dd>
              </div>
              <div>
                <dt>仓库</dt>
                <dd>
                  {target?.owner}/{target?.repo}
                </dd>
              </div>
              <div>
                <dt>分支</dt>
                <dd>{target?.branch}</dd>
              </div>
              <div>
                <dt>同步文件</dt>
                <dd>{target?.path}</dd>
              </div>
            </dl>
            {fileUrl ? (
              <a className="cloud-repo-link" href={fileUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={13} />
                在 GitHub 查看云端文件
              </a>
            ) : null}
          </div>

          {status.error ? (
            <div className="form-banner-error" role="alert">
              {status.error}
            </div>
          ) : null}
          {!status.syncing && status.pending && !status.error ? (
            <p className="cloud-hint">检测到本地改动，稍后会自动同步。</p>
          ) : null}

          <div className="cloud-tips">
            <ShieldCheck size={16} />
            <p>
              {oauthMode
                ? '每次打卡后约 2 秒自动同步到云端；页面打开时每分钟拉取其他设备的改动，失败会自动重试。登录凭证仅保存在本机浏览器。'
                : '每次打卡后约 2 秒自动同步到云端；页面打开时每分钟拉取其他设备的改动，失败会自动重试。Token 仅保存在本机浏览器。'}
            </p>
          </div>

          {oauthMode ? (
            <p className="cloud-privacy">
              断开不会自动撤销 GitHub 授权；如需彻底撤销，请到{' '}
              <a
                href="https://github.com/settings/applications"
                target="_blank"
                rel="noreferrer"
              >
                GitHub → Settings → Applications
              </a>{' '}
              移除 MileMark。
            </p>
          ) : null}
        </div>
      ) : (
        <div className="cloud-form">
          {oauthEnabled ? (
            <section className="cloud-oauth-card">
              <div className="cloud-oauth-head">
                <span className="cloud-oauth-icon" aria-hidden="true">
                  <LogIn size={18} />
                </span>
                <div className="cloud-oauth-text">
                  <strong>使用 GitHub 账号登录</strong>
                  <p>授权后自动创建私有仓库并完成首次同步，无需填写 Token。</p>
                </div>
              </div>
              <ul className="cloud-oauth-points">
                <li>
                  <Check size={13} />
                  <span>
                    自动识别账号，创建（或复用）私有仓库 <code>milemark-data</code>
                  </span>
                </li>
                <li>
                  <Check size={13} />
                  <span>首次登录会把本机记录与云端数据逐条合并</span>
                </li>
                <li>
                  <Check size={13} />
                  <span>登录凭证仅保存在本机浏览器，可随时断开</span>
                </li>
              </ul>
              <button
                type="button"
                className="btn btn-primary btn-block cloud-oauth-btn"
                onClick={handleGitHubLogin}
                disabled={busy}
              >
                {status.authenticating ? (
                  <LoaderCircle size={17} className="spin" />
                ) : (
                  <LogIn size={17} />
                )}
                {status.authenticating ? '正在完成 GitHub 登录…' : '使用 GitHub 账号登录'}
              </button>
              <p className="cloud-oauth-note">
                首次登录会跳转到 GitHub 授权页。GitHub OAuth App
                只能申请仓库级别的授权，用于自动创建并读写你的私有同步仓库。
              </p>
            </section>
          ) : (
            <div className="cloud-intro">
              <strong>数据存在你自己的 GitHub 私有仓库</strong>
              <p>
                不经过第三方服务器，换设备登录同一个 Token 即可合并全部记录。当前站点未配置
                GitHub 一键登录，可使用下方 Fine-grained Token 连接。
              </p>
            </div>
          )}

          {oauthEnabled ? (
            <button
              type="button"
              className="cloud-toggle-link"
              onClick={() => {
                setShowTokenForm((prev) => !prev);
                setFormError(null);
                setErrorField(null);
              }}
              aria-expanded={showTokenForm}
            >
              <KeyRound size={13} />
              {showTokenForm ? '收起 Fine-grained Token 方式' : '改用 Fine-grained Token 连接（高级）'}
            </button>
          ) : null}

          {formError || status.error ? (
            <div ref={errorRef} className="form-banner-error" role="alert">
              {formError ?? status.error}
            </div>
          ) : null}

          {tokenFormVisible ? (
            <form
              id="cloud-connect-form"
              className="cloud-form cloud-token-form"
              onSubmit={handleConnect}
            >
              {oauthEnabled ? (
                <p className="cloud-token-intro">
                  已有私有仓库或 Fine-grained Token？也可以手动填写仓库信息连接。
                </p>
              ) : null}

              <ol className="cloud-steps">
                <li>
                  <strong>新建一个私有仓库</strong>
                  <p>
                    如 <code>milemark-data</code>，勾选 Add a README file 初始化主分支。
                    <a href="https://github.com/new" target="_blank" rel="noreferrer">
                      去新建
                      <ExternalLink size={11} />
                    </a>
                  </p>
                </li>
                <li>
                  <strong>生成专用 Fine-grained Token</strong>
                  <p>
                    Repository access 只选该私有仓库，权限开启{' '}
                    <code>Contents: Read and write</code>。
                    <a
                      href="https://github.com/settings/personal-access-tokens/new"
                      target="_blank"
                      rel="noreferrer"
                    >
                      去生成
                      <ExternalLink size={11} />
                    </a>
                  </p>
                </li>
                <li>
                  <strong>填写信息并连接</strong>
                  <p>首次连接会把本机与云端数据合并，之后每次打卡自动同步。</p>
                </li>
              </ol>

              <div className="form-grid two">
                <label className="field">
                  <span className="field-label">GitHub 用户名</span>
                  <input
                    className={`text-input${errorField === 'owner' ? ' has-error' : ''}`}
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    placeholder="例如 Unusual6"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </label>
                <label className="field">
                  <span className="field-label">私有仓库名</span>
                  <input
                    className={`text-input${errorField === 'repo' ? ' has-error' : ''}`}
                    value={repo}
                    onChange={(e) => setRepo(e.target.value)}
                    placeholder="milemark-data"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </label>
              </div>

              <div className="form-grid two">
                <label className="field">
                  <span className="field-label">分支</span>
                  <input
                    className="text-input"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="main"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </label>
                <label className="field">
                  <span className="field-label">同步文件路径</span>
                  <input
                    className={`text-input${errorField === 'path' ? ' has-error' : ''}`}
                    value={path}
                    onChange={(e) => setPath(e.target.value)}
                    placeholder="milemark-state.json"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </label>
              </div>

              <label className="field">
                <span className="field-label">
                  <KeyRound size={13} />
                  Fine-grained Token
                </span>
                <input
                  className={`text-input${errorField === 'token' ? ' has-error' : ''}`}
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="github_pat_..."
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </label>

              <p className="cloud-privacy">
                Token 仅保存在本机浏览器 localStorage，只能读写这一个私有仓库；请勿在公共设备上保存，随时可在
                GitHub 撤销或在此断开。
              </p>
            </form>
          ) : null}
        </div>
      )}
    </Sheet>
  );
}
