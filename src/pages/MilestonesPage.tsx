import { useMemo, useState, type CSSProperties } from 'react';
import { CircleCheckBig, Sparkles } from 'lucide-react';
import { BadgeMedal } from '../components/BadgeMedal';
import { ProgressBar } from '../components/charts';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  TIER_META,
  computeUnlockDates,
  countUnlocked,
  formatBadgeRemaining,
  getLevelInfo,
  getUpcomingBadges,
  progressPercent,
  type BadgeCategory,
  type BadgeStatus,
} from '../data/badges';
import { formatMonthDay } from '../lib/date';
import type { CustomSport, Workout } from '../types';

interface Props {
  badges: BadgeStatus[];
  workouts: Workout[];
  customSports?: readonly CustomSport[];
  onOpenBadge: (id: string) => void;
}

type Filter = 'all' | BadgeCategory;

export function MilestonesPage({
  badges,
  workouts,
  customSports = [],
  onOpenBadge,
}: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const unlockedCount = countUnlocked(badges);
  const level = getLevelInfo(unlockedCount);
  const upcoming = useMemo(() => getUpcomingBadges(badges, 4), [badges]);
  const unlockDates = useMemo(
    () => computeUnlockDates(workouts, customSports),
    [customSports, workouts],
  );

  const ringSize = 98;
  const ringStroke = 7;
  const r = (ringSize - ringStroke) / 2;
  const c = 2 * Math.PI * r;

  const list = useMemo(
    () => (filter === 'all' ? badges : badges.filter((b) => b.category === filter)),
    [badges, filter],
  );

  return (
    <div className="page milestones-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">MILESTONES</p>
          <h1>里程碑</h1>
        </div>
        <span className="head-count">
          {unlockedCount} / {badges.length} 已点亮
        </span>
      </header>

      <section className="level-card" aria-label="里程碑等级">
        <div className="level-ring" style={{ width: ringSize, height: ringSize }}>
          <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`}>
            <defs>
              <linearGradient id="level-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#ECFF9C" />
                <stop offset="0.55" stopColor="#D4FF4F" />
                <stop offset="1" stopColor="#6FE7F5" />
              </linearGradient>
            </defs>
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={r}
              fill="none"
              stroke="rgba(255,255,255,0.09)"
              strokeWidth={ringStroke}
            />
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={r}
              fill="none"
              stroke="url(#level-grad)"
              strokeWidth={ringStroke}
              strokeLinecap={level.progress > 0 ? 'round' : 'butt'}
              strokeDasharray={`${c * level.progress} ${c}`}
              transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
            />
          </svg>
          <div className="level-ring-center">
            <span className="level-lv">Lv.{level.current.level}</span>
            <span className="level-en">{level.current.en}</span>
          </div>
        </div>
        <div className="level-info">
          <p className="eyebrow">当前称号</p>
          <h2>
            {level.current.name}
            <span>Lv.{level.current.level}</span>
          </h2>
          <p className="level-count">
            已点亮 <strong>{unlockedCount}</strong> / {badges.length} 枚徽章
          </p>
          <ProgressBar value={level.progress} className="level-bar" />
          <p className="level-next">
            {level.next
              ? `再解锁 ${level.toNext} 枚，升级为「${level.next.name}」`
              : '全部等级达成，你是真正的传奇'}
          </p>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <h2>即将解锁</h2>
            <p>离你最近的下一批里程碑</p>
          </div>
        </div>
        {upcoming.length > 0 ? (
          <div className="upcoming-scroll">
            {upcoming.map((b) => (
              <button
                key={b.id}
                type="button"
                className="upcoming-card"
                onClick={() => onOpenBadge(b.id)}
              >
                <span className="upcoming-top">
                  <BadgeMedal badge={b} size={42} unlocked={false} />
                  <span className="upcoming-percent">
                    {b.value > 0 ? `${progressPercent(b)}%` : '待开启'}
                  </span>
                </span>
                <span className="upcoming-name">{b.name}</span>
                <ProgressBar value={b.progress} />
                <span className="upcoming-sub">
                  {b.value > 0 ? `还差 ${formatBadgeRemaining(b.remaining, b.unit)}` : b.desc}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="upcoming-done">
            <span className="upcoming-done-icon">
              <Sparkles size={20} />
            </span>
            <div>
              <strong>所有徽章都已点亮</strong>
              <p>传奇仍在继续，去刷新属于你的新纪录吧。</p>
            </div>
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <h2>徽章墙</h2>
            <p>
              共 {badges.length} 枚 · 已点亮 {unlockedCount} 枚
            </p>
          </div>
        </div>

        <div className="chip-scroll badge-filters" role="tablist" aria-label="按类别筛选徽章">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`filter-chip ${filter === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            全部
            <span>{badges.length}</span>
          </button>
          {CATEGORY_ORDER.map((cat) => {
            const listInCat = badges.filter((b) => b.category === cat);
            const done = listInCat.filter((b) => b.unlocked).length;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={filter === cat}
                className={`filter-chip ${filter === cat ? 'is-active' : ''}`}
                onClick={() => setFilter(cat)}
              >
                {CATEGORY_LABELS[cat]}
                <span>
                  {done}/{listInCat.length}
                </span>
              </button>
            );
          })}
        </div>

        <div className="badge-grid">
          {list.map((b) => {
            const tier = TIER_META[b.tier];
            const date = unlockDates[b.id];
            return (
              <button
                key={b.id}
                type="button"
                className={`badge-card ${b.unlocked ? 'is-unlocked' : ''}`}
                style={{ '--tier-glow': tier.glow } as CSSProperties}
                onClick={() => onOpenBadge(b.id)}
              >
                <div className="badge-card-top">
                  <BadgeMedal badge={b} size={54} unlocked={b.unlocked} />
                  <span className={`tier-tag tier-${b.tier}`}>{tier.label}</span>
                </div>
                <h3 className="badge-card-name">{b.name}</h3>
                <p className="badge-card-desc">{b.desc}</p>
                <div className="badge-card-foot">
                  {b.unlocked ? (
                    <span className="badge-unlocked-text">
                      <CircleCheckBig size={14} />
                      {date ? `${formatMonthDay(date)} 解锁` : '已解锁'}
                    </span>
                  ) : (
                    <>
                      <ProgressBar value={b.progress} />
                      <span className="badge-locked-text">
                        {b.value > 0
                          ? `${progressPercent(b)}% · 还差 ${formatBadgeRemaining(b.remaining, b.unit)}`
                          : '尚未开始'}
                      </span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
