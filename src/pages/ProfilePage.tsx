import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
} from 'react';
import {
  Check,
  ChevronRight,
  Cloud,
  CloudCheck,
  Database,
  Dumbbell,
  ImageDown,
  Minus,
  Pencil,
  Plus,
  Smartphone,
  Sparkles,
  Target,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Donut, Heatmap, MonthlyBars } from '../components/charts';
import { CloudSyncSheet } from '../components/CloudSyncSheet';
import { CustomSportsSheet } from '../components/CustomSportsSheet';
import { LogoMark, SportGlyph } from '../components/glyphs';
import { PosterSheet } from '../components/PosterSheet';
import type { ConfirmOptions } from '../components/Sheet';
import { countUnlocked, getLevelInfo, type BadgeStatus } from '../data/badges';
import { CORE_SPORTS, formatSportTotal, sportConfig, visibleSportIds } from '../data/sports';
import { diffDays, formatDuration, formatHours, toKey, todayKey } from '../lib/date';
import { formatInt } from '../lib/format';
import { buildMonthlySeries, type OverallStats } from '../lib/stats';
import { formatSyncTime, useCloudSync, type CloudStatus } from '../store/cloudSync';
import { actions } from '../store/useAppState';
import type { AppState } from '../types';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface Props {
  state: AppState;
  stats: OverallStats;
  badges: BadgeStatus[];
  askConfirm: (options: ConfirmOptions) => void;
  showToast: (text: string) => void;
}

function cloudSummary(cloud: CloudStatus): string {
  if (!cloud.configured) {
    return cloud.authenticating ? '正在完成 GitHub 登录…' : '备份到 GitHub 私有仓库，换机不丢失';
  }
  if (cloud.authenticating) return '正在完成 GitHub 登录…';
  if (cloud.syncing) return '正在同步…';
  if (cloud.error) return '同步失败，点击查看';
  if (cloud.pending) return '有本地改动，稍后自动同步';
  return cloud.lastSyncAt ? `已同步 · ${formatSyncTime(cloud.lastSyncAt)}` : '已开启，等待首次同步';
}

export function ProfilePage({ state, stats, badges, askConfirm, showToast }: Props) {
  const { profile, workouts, account } = state;
  const today = todayKey();
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.nickname);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const cloud = useCloudSync();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const customSports = profile.customSports ?? [];
  const avatarUrl = account?.avatarUrl ?? '';

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as InstallPromptEvent);
    };
    const onInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  const unlockedCount = countUnlocked(badges);
  const level = getLevelInfo(unlockedCount);

  const joinedDays = useMemo(() => {
    const joined = toKey(new Date(profile.joinedAt));
    return Math.max(1, diffDays(today, joined) + 1);
  }, [profile.joinedAt, today]);

  const monthly = useMemo(() => buildMonthlySeries(workouts, 6, today), [workouts, today]);

  const visibleSports = useMemo(
    () => visibleSportIds(customSports, workouts.map((w) => w.sport), profile.sportOrder),
    [customSports, workouts, profile.sportOrder],
  );

  const donutData = useMemo(
    () =>
      visibleSports
        .filter((id) => (stats.bySport[id]?.sessions ?? 0) > 0)
        .map((id) => {
          const cfg = sportConfig(id, customSports);
          return {
            id,
            name: cfg.name,
            color: cfg.color,
            sessions: stats.bySport[id].sessions,
          };
        }),
    [customSports, stats, visibleSports],
  );

  const initial = (profile.nickname || 'M').trim().charAt(0).toUpperCase();

  function startEditName() {
    setNameDraft(profile.nickname);
    setEditingName(true);
  }

  function saveName() {
    const next = nameDraft.trim();
    if (!next) {
      showToast('昵称不能为空');
      return;
    }
    actions.updateProfile({ nickname: next });
    setEditingName(false);
    showToast('昵称已更新');
  }

  function changeGoal(delta: number) {
    const next = Math.min(7, Math.max(1, profile.weeklyGoal + delta));
    if (next === profile.weeklyGoal) return;
    actions.updateProfile({ weeklyGoal: next });
  }

  function handleExport() {
    const json = actions.exportJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `milemark-backup-${today}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`已导出 ${workouts.length} 条训练记录`);
  }

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      showToast('文件不是有效的 JSON，请重新选择');
      return;
    }
    const run = () => {
      const res = actions.importJSON(parsed);
      if (res.ok) {
        showToast(
          res.skipped > 0
            ? `已导入 ${res.imported} 条记录，跳过 ${res.skipped} 条无效数据`
            : `已导入 ${res.imported} 条训练记录`,
        );
      } else {
        showToast(res.error);
      }
    };
    if (workouts.length > 0) {
      askConfirm({
        title: '导入并替换现有数据？',
        message: `导入会用备份内容覆盖当前的 ${workouts.length} 条记录与个人设置。`,
        confirmText: '继续导入',
        onConfirm: run,
      });
    } else {
      run();
    }
  }

  function handleLoadDemo() {
    const run = () => {
      actions.loadDemo();
      showToast('示例数据已载入');
    };
    if (workouts.length === 0) {
      run();
      return;
    }
    askConfirm({
      title: '载入示例数据？',
      message: '当前记录会被示例数据替换，建议先导出备份。',
      confirmText: '载入示例',
      onConfirm: run,
    });
  }

  function handleClear() {
    askConfirm({
      title: '清空所有数据？',
      message: `将删除全部 ${workouts.length} 条训练记录，徽章与统计会一并清零，且无法恢复。`,
      confirmText: '清空数据',
      danger: true,
      onConfirm: () => {
        actions.clearWorkouts();
        showToast('所有训练记录已清空');
      },
    });
  }

  function startFresh() {
    askConfirm({
      title: '清空示例数据，开始记录？',
      message: '示例数据会被移除，昵称与目标将恢复默认，你可以随时开始自己的打卡。',
      confirmText: '开始记录',
      onConfirm: () => {
        actions.clearWorkouts();
        actions.updateProfile({
          nickname: '运动者',
          weeklyGoal: 4,
          focusSports: [...CORE_SPORTS],
          sportOrder: [],
          customSports: [],
        });
        showToast('示例数据已清空，出发吧！');
      },
    });
  }

  async function handleInstall() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallPrompt(null);
    if (choice.outcome === 'accepted') showToast('已添加到主屏幕');
  }

  return (
    <div className="page profile-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">PROFILE</p>
          <h1>我的</h1>
        </div>
        <span className="head-count">
          {level.current.name} · Lv.{level.current.level}
        </span>
      </header>

      {profile.isDemo ? (
        <div className="demo-banner">
          <span className="demo-banner-icon">
            <Sparkles size={17} />
          </span>
          <div className="demo-banner-text">
            <strong>正在浏览示例数据</strong>
            <p>快速体验统计与里程碑，随时可以清空开始自己的旅程。</p>
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={startFresh}>
            开始记录
          </button>
        </div>
      ) : null}

      <section className="profile-card">
        <div className="profile-avatar" aria-hidden="true">
          {account?.avatarUrl && !avatarFailed ? (
            <img
              className="profile-avatar-img"
              src={account.avatarUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            initial
          )}
        </div>
        <div className="profile-info">
          {editingName ? (
            <div className="name-edit">
              <input
                className="text-input name-input"
                value={nameDraft}
                maxLength={12}
                autoFocus
                aria-label="昵称"
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveName();
                  if (e.key === 'Escape') setEditingName(false);
                }}
              />
              <button type="button" className="icon-btn name-save" onClick={saveName} aria-label="保存昵称">
                <Check size={17} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditingName(false)}
                aria-label="取消编辑"
              >
                <X size={17} />
              </button>
            </div>
          ) : (
            <div className="profile-name-row">
              <h2 className="profile-name">{profile.nickname}</h2>
              <button
                type="button"
                className="icon-btn name-edit-btn"
                onClick={startEditName}
                aria-label="编辑昵称"
              >
                <Pencil size={15} />
              </button>
            </div>
          )}
          <div className="profile-tags">
            <span className="level-pill">
              <span className="level-pill-dot" aria-hidden="true" />
              Lv.{level.current.level} {level.current.name}
            </span>
            <span className="soft-pill">加入 {joinedDays} 天</span>
            <span className="soft-pill">已点亮 {unlockedCount} 枚徽章</span>
            {account ? (
              <span
                className="soft-pill profile-handle"
                title={account.id ? `GitHub ID ${account.id}` : 'GitHub 账号'}
              >
                @{account.login}
              </span>
            ) : null}
            {account?.id ? <span className="soft-pill">ID {account.id}</span> : null}
          </div>
        </div>
      </section>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-label">累计打卡</span>
          <strong className="stat-value">
            {stats.totalSessions}
            <small>次</small>
          </strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">累计时长</span>
          <strong className="stat-value">
            {formatHours(stats.totalDurationMin)}
            <small>小时</small>
          </strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">累计消耗</span>
          <strong className="stat-value">
            {formatInt(stats.totalCalories)}
            <small>千卡</small>
          </strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">活跃天数</span>
          <strong className="stat-value">
            {stats.activeDays}
            <small>天</small>
          </strong>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>运动分布</h2>
            <p>按打卡次数统计</p>
          </div>
        </div>
        {stats.totalSessions > 0 ? (
          <div className="dist-body">
            <Donut data={donutData} total={stats.totalSessions} />
            <ul className="dist-legend">
              {donutData.map((d) => (
                <li key={d.id}>
                  <span className="dist-dot" style={{ background: d.color }} />
                  <span className="dist-name">{d.name}</span>
                  <span className="dist-count">{d.sessions} 次</span>
                  <span className="dist-pct">
                    {Math.round((d.sessions / stats.totalSessions) * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="panel-empty">完成第一次训练后，这里会显示你的项目分布。</p>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>近 6 个月节奏</h2>
            <p>每月打卡次数</p>
          </div>
        </div>
        <MonthlyBars points={monthly} />
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>训练热力图</h2>
            <p>从第一次打卡到今天的每一次出发，点击格子查看当日总次数、距离与时长</p>
          </div>
        </div>
        <Heatmap workouts={workouts} weeks={18} customSports={customSports} />
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>各项目累计</h2>
            <p>每一个项目，都值得被记住</p>
          </div>
        </div>
        <ul className="sport-totals">
          {visibleSports.map((id) => {
            const sport = sportConfig(id, customSports);
            const s = stats.bySport[id];
            const sessions = s?.sessions ?? 0;
            return (
              <li
                key={id}
                className={`sport-total-row ${sessions === 0 ? 'is-empty' : ''}`}
                style={{ '--c': sport.color, '--c-soft': sport.soft } as CSSProperties}
              >
                <span className="sport-total-icon">
                  <SportGlyph icon={sport.icon} size={18} />
                </span>
                <span className="sport-total-main">
                  <strong>{sport.name}</strong>
                  <small>
                    {s && sessions > 0
                      ? `${sessions} 次 · ${formatDuration(s.durationMin)}`
                      : '尚未开始'}
                  </small>
                </span>
                <span className="sport-total-value">
                  {s && sessions > 0 ? formatSportTotal(id, s, customSports) : '—'}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>设置</h2>
            <p>目标与数据管理</p>
          </div>
        </div>

        <div className="setting-row">
          <span className="setting-icon">
            <Target size={18} />
          </span>
          <div className="setting-text">
            <strong>每周训练目标</strong>
            <small>用于首页进度环计算</small>
          </div>
          <div className="goal-stepper">
            <button
              type="button"
              className="stepper-btn"
              disabled={profile.weeklyGoal <= 1}
              onClick={() => changeGoal(-1)}
              aria-label="减少每周目标"
            >
              <Minus size={15} />
            </button>
            <span className="stepper-value">
              {profile.weeklyGoal}
              <small>次</small>
            </span>
            <button
              type="button"
              className="stepper-btn"
              disabled={profile.weeklyGoal >= 7}
              onClick={() => changeGoal(1)}
              aria-label="增加每周目标"
            >
              <Plus size={15} />
            </button>
          </div>
        </div>

        <div className="setting-list">
          <button
            type="button"
            className="setting-row is-button"
            onClick={() => setCustomOpen(true)}
          >
            <span className="setting-icon">
              <Dumbbell size={18} />
            </span>
            <div className="setting-text">
              <strong>自定义运动类型</strong>
              <small>
                {customSports.length > 0
                  ? `已创建 ${customSports.length} 个 · 点击管理`
                  : '添加专属项目，记录每一种热爱'}
              </small>
            </div>
            <ChevronRight size={17} className="setting-chevron" />
          </button>
          <button type="button" className="setting-row is-button" onClick={() => setCloudOpen(true)}>
            <span className="setting-icon">
              {cloud.configured ? <CloudCheck size={18} /> : <Cloud size={18} />}
            </span>
            <div className="setting-text">
              <strong>云端同步</strong>
              <small>{cloudSummary(cloud)}</small>
            </div>
            <ChevronRight size={17} className="setting-chevron" />
          </button>
          <button
            type="button"
            className="setting-row is-button"
            onClick={() => setPosterOpen(true)}
          >
            <span className="setting-icon">
              <ImageDown size={18} />
            </span>
            <div className="setting-text">
              <strong>导出运动海报</strong>
              <small>生成可保存、分享的成绩海报</small>
            </div>
            <ChevronRight size={17} className="setting-chevron" />
          </button>
          <button
            type="button"
            className="setting-row is-button"
            onClick={() => fileInputRef.current?.click()}
          >
            <span className="setting-icon">
              <Upload size={18} />
            </span>
            <div className="setting-text">
              <strong>导入数据</strong>
              <small>从 MileMark 备份恢复记录</small>
            </div>
            <ChevronRight size={17} className="setting-chevron" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            onChange={handleImportFile}
          />
          <button type="button" className="setting-row is-button" onClick={handleLoadDemo}>
            <span className="setting-icon">
              <Database size={18} />
            </span>
            <div className="setting-text">
              <strong>载入示例数据</strong>
              <small>体验完整的统计与里程碑</small>
            </div>
            <ChevronRight size={17} className="setting-chevron" />
          </button>
          {installPrompt ? (
            <button type="button" className="setting-row is-button" onClick={handleInstall}>
              <span className="setting-icon">
                <Smartphone size={18} />
              </span>
              <div className="setting-text">
                <strong>安装到主屏幕</strong>
                <small>像原生 App 一样全屏使用</small>
              </div>
              <ChevronRight size={17} className="setting-chevron" />
            </button>
          ) : null}
          <button
            type="button"
            className="setting-row is-button is-danger"
            onClick={handleClear}
            disabled={workouts.length === 0}
          >
            <span className="setting-icon">
              <Trash2 size={18} />
            </span>
            <div className="setting-text">
              <strong>清空所有数据</strong>
              <small>
                {workouts.length > 0 ? '删除全部训练记录，不可恢复' : '当前没有可清空的记录'}
              </small>
            </div>
            <ChevronRight size={17} className="setting-chevron" />
          </button>
        </div>
      </section>

      <footer className="profile-foot">
        <div className="brand brand-center">
          <LogoMark size={22} />
          <span className="brand-word">MILEMARK</span>
        </div>
        <p>v1.0.0 · 每一步，都算数</p>
        <p className="profile-foot-note">
          {cloud.configured
            ? '训练数据已开启云同步，仅保存在本机与你自己的 GitHub 私有仓库。'
            : '数据仅保存在本机浏览器，可在设置中开启 GitHub 云端同步。'}
        </p>
      </footer>

      {customOpen ? (
        <CustomSportsSheet
          customSports={customSports}
          workouts={workouts}
          onClose={() => setCustomOpen(false)}
          askConfirm={askConfirm}
          showToast={showToast}
        />
      ) : null}

      {cloudOpen ? (
        <CloudSyncSheet
          onClose={() => setCloudOpen(false)}
          askConfirm={askConfirm}
          showToast={showToast}
        />
      ) : null}

      {posterOpen ? (
        <PosterSheet
          state={state}
          stats={stats}
          badges={badges}
          onClose={() => setPosterOpen(false)}
          onExportJSON={handleExport}
          showToast={showToast}
        />
      ) : null}
    </div>
  );
}
