import type { CSSProperties } from 'react';
import {
  CalendarRange,
  Check,
  ChevronRight,
  Flame,
  Plus,
  Sparkles,
} from 'lucide-react';
import { BadgeMedal } from '../components/BadgeMedal';
import { ProgressBar, WeeklyRing } from '../components/charts';
import { LogoMark, SportGlyph } from '../components/glyphs';
import { WorkoutCard } from '../components/WorkoutCard';
import {
  badgeProgressText,
  countUnlocked,
  formatBadgeRemaining,
  getLevelInfo,
  progressPercent,
  type BadgeStatus,
} from '../data/badges';
import { formatSportTotal, selectableSportIds, sportConfig } from '../data/sports';
import type { AppState, SportId } from '../types';
import {
  WEEKDAY_LABELS,
  formatDuration,
  formatMonthDay,
  formatWeekRange,
  getGreeting,
  todayKey,
  weekdayMon0,
  weekdayShort,
} from '../lib/date';
import type { OverallStats } from '../lib/stats';
import type { TabId } from '../components/TabBar';

interface Props {
  state: AppState;
  stats: OverallStats;
  badges: BadgeStatus[];
  onOpenLog: (sport?: SportId) => void;
  onNavigate: (tab: TabId) => void;
  onOpenDetail: (id: string) => void;
}

export function HomePage({ state, stats, badges, onOpenLog, onNavigate, onOpenDetail }: Props) {
  const today = todayKey();
  const { profile, workouts } = state;
  const unlockedCount = countUnlocked(badges);
  const level = getLevelInfo(unlockedCount);
  const todayIdx = weekdayMon0(today);
  const remaining = Math.max(0, profile.weeklyGoal - stats.weekCount);
  const achieved = remaining === 0;

  const customSports = profile.customSports ?? [];
  const selectable = selectableSportIds(customSports, profile.sportOrder);
  const orderedSports: SportId[] =
    profile.sportOrder.length > 0
      ? selectable
      : [
          ...profile.focusSports.filter(
            (s, i, arr) => arr.indexOf(s) === i && selectable.includes(s),
          ),
          ...selectable.filter((s) => !profile.focusSports.includes(s)),
        ];

  const todayWorkouts = workouts
    .filter((w) => w.date === today)
    .sort((a, b) => b.createdAt - a.createdAt);

  const upcoming = badges
    .filter((b) => !b.unlocked)
    .sort((a, b) => b.progress - a.progress || a.order - b.order);
  const next = upcoming[0] ?? null;

  const heroTitle = achieved ? '本周目标已达成' : `再练 ${remaining} 次，本周达标`;
  const heroSub =
    stats.weekCount === 0
      ? '本周还没有训练，从一次轻松打卡开始'
      : achieved
        ? `本周已训练 ${formatDuration(stats.weekDurationMin)}，节奏很棒`
        : `本周已训练 ${formatDuration(stats.weekDurationMin)}，状态在线`;

  const initial = (profile.nickname || 'M').trim().charAt(0).toUpperCase();

  return (
    <div className="page home-page">
      <header className="home-top">
        <div className="brand">
          <LogoMark size={32} />
          <span className="brand-word">MILEMARK</span>
          {profile.isDemo ? <span className="demo-tag">示例</span> : null}
        </div>
        <button
          type="button"
          className="avatar-btn"
          onClick={() => onNavigate('profile')}
          aria-label="前往我的主页"
        >
          <span className="avatar">{initial}</span>
        </button>
      </header>

      <section className="home-greeting">
        <div>
          <p className="eyebrow">
            {formatMonthDay(today)} · {weekdayShort(today)}
          </p>
          <h1>
            {getGreeting()}，{profile.nickname}
          </h1>
        </div>
        <span className="level-pill">
          <span className="level-pill-dot" aria-hidden="true" />
          Lv.{level.current.level} {level.current.name}
        </span>
      </section>

      <section className="hero-card" aria-label="本周训练节奏">
        <svg className="hero-deco" viewBox="0 0 360 190" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M-20 168 56 104l46 34 60-80 60 64 42-30 126 88"
            fill="none"
            stroke="rgba(212,255,79,0.18)"
            strokeWidth="1.5"
          />
          <path
            d="M-20 190 44 142l54 28 56-58 64 46 42-22 130 70"
            fill="none"
            stroke="rgba(255,255,255,0.07)"
            strokeWidth="1.2"
          />
        </svg>

        <div className="hero-top">
          <span className="hero-eyebrow">
            <CalendarRange size={14} />
            本周节奏 · {formatWeekRange(stats.weekStart)}
          </span>
          <span className={`streak-chip ${stats.currentStreak > 0 ? 'is-active' : ''}`}>
            <Flame size={15} />
            连续 {stats.currentStreak} 天
          </span>
        </div>

        <div className="hero-main">
          <WeeklyRing count={stats.weekCount} goal={profile.weeklyGoal} />
          <div className="hero-copy">
            <h2>{heroTitle}</h2>
            <p>{heroSub}</p>
          </div>
        </div>

        <div className="week-dots">
          {WEEKDAY_LABELS.map((label, i) => {
            const active = stats.weekDays[i];
            const isToday = i === todayIdx;
            const future = i > todayIdx;
            return (
              <div
                key={label}
                className={`week-day ${active ? 'is-active' : ''} ${isToday ? 'is-today' : ''} ${
                  future ? 'is-future' : ''
                }`}
              >
                <span className="week-dot">{active ? <Check size={12} strokeWidth={3.2} /> : null}</span>
                <span className="week-day-label">{label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {next ? (
        <button type="button" className="next-milestone" onClick={() => onNavigate('milestones')}>
          <BadgeMedal badge={next} size={48} unlocked={false} />
          <span className="next-body">
            <span className="next-top">
              <span className="eyebrow">下一座里程碑</span>
              <span className="next-percent">
                {next.value > 0 ? `${progressPercent(next)}%` : '待开启'}
              </span>
            </span>
            <span className="next-name">{next.name}</span>
            <ProgressBar value={next.progress} className="next-bar" />
            <span className="next-sub">
              {next.value > 0
                ? `${badgeProgressText(next)} · 还差 ${formatBadgeRemaining(next.remaining, next.unit)}`
                : next.desc}
            </span>
          </span>
          <ChevronRight size={18} className="next-chevron" />
        </button>
      ) : (
        <div className="next-milestone is-done">
          <span className="next-done-icon">
            <Sparkles size={20} />
          </span>
          <span className="next-body">
            <span className="eyebrow">全部里程碑</span>
            <span className="next-name">所有徽章已点亮</span>
            <span className="next-sub">传奇旅程仍在继续，去创造新的纪录吧</span>
          </span>
        </div>
      )}

      <section className="section">
        <div className="section-head">
          <div>
            <h2>开始训练</h2>
            <p>选择项目，记录今天的突破</p>
          </div>
        </div>
        <div className="sport-grid">
          {orderedSports.map((id) => {
            const sport = sportConfig(id, customSports);
            const stat = stats.bySport[id];
            const sessions = stat?.sessions ?? 0;
            return (
              <button
                key={id}
                type="button"
                className="sport-tile"
                style={
                  {
                    '--c': sport.color,
                    '--c-soft': sport.soft,
                    '--c-border': sport.border,
                  } as CSSProperties
                }
                onClick={() => onOpenLog(id)}
              >
                <span className="sport-tile-icon">
                  <SportGlyph icon={sport.icon} size={21} />
                </span>
                <span className="sport-tile-name">{sport.name}</span>
                <span className="sport-tile-stat">
                  {stat && sessions > 0 ? `累计 ${formatSportTotal(id, stat, customSports)}` : '尚未开始'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <h2>今日打卡</h2>
            <p>
              {stats.todayCount > 0
                ? `今天已完成 ${stats.todayCount} 次训练`
                : '今天还没有训练记录'}
            </p>
          </div>
          {todayWorkouts.length > 0 ? (
            <button type="button" className="link-btn" onClick={() => onOpenLog()}>
              <Plus size={15} />
              再练一次
            </button>
          ) : null}
        </div>

        {todayWorkouts.length > 0 ? (
          <div className="workout-list">
            {todayWorkouts.map((w) => (
              <WorkoutCard
                key={w.id}
                workout={w}
                customSports={customSports}
                onClick={() => onOpenDetail(w.id)}
              />
            ))}
          </div>
        ) : (
          <button type="button" className="empty-today" onClick={() => onOpenLog()}>
            <span className="empty-today-icon">
              <Plus size={22} />
            </span>
            <span className="empty-today-text">
              <strong>记录今天的第一次训练</strong>
              <small>哪怕只是 20 分钟，也值得被记住</small>
            </span>
            <ChevronRight size={18} />
          </button>
        )}
      </section>
    </div>
  );
}
