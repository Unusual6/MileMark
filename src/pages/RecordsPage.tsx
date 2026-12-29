import { useMemo, useState, type CSSProperties } from 'react';
import { Plus, Trophy } from 'lucide-react';
import { SportGlyph } from '../components/glyphs';
import { WorkoutCard } from '../components/WorkoutCard';
import { sportConfig, visibleSportIds } from '../data/sports';
import {
  addDays,
  formatHours,
  formatMonthDay,
  formatMonthTitle,
  todayKey,
  weekdayShort,
} from '../lib/date';
import { formatInt } from '../lib/format';
import { computePersonalBests } from '../lib/pb';
import { groupByDate, groupByMonth, type OverallStats } from '../lib/stats';
import type { CustomSport, SportId, Workout } from '../types';

interface Props {
  workouts: Workout[];
  stats: OverallStats;
  customSports?: readonly CustomSport[];
  sportOrder?: readonly SportId[];
  onOpenLog: (sport?: SportId) => void;
  onOpenDetail: (id: string) => void;
}

type Filter = 'all' | SportId;

export function RecordsPage({
  workouts,
  stats,
  customSports = [],
  sportOrder = [],
  onOpenLog,
  onOpenDetail,
}: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const today = todayKey();
  const yesterday = addDays(today, -1);

  const visibleSports = useMemo(
    () => visibleSportIds(customSports, workouts.map((w) => w.sport), sportOrder),
    [customSports, workouts, sportOrder],
  );

  const personalBests = useMemo(
    () => computePersonalBests(workouts, customSports, filter === 'all' ? visibleSports : [filter]),
    [customSports, filter, visibleSports, workouts],
  );

  const counts = useMemo(() => {
    const map = new Map<SportId, number>();
    for (const w of workouts) map.set(w.sport, (map.get(w.sport) ?? 0) + 1);
    return map;
  }, [workouts]);

  const filtered = useMemo(
    () => (filter === 'all' ? workouts : workouts.filter((w) => w.sport === filter)),
    [filter, workouts],
  );

  const sections = useMemo(
    () =>
      groupByMonth(filtered).map((g) => ({
        month: g.month,
        total: g.workouts.length,
        days: groupByDate(g.workouts),
      })),
    [filtered],
  );

  const pullupDayTotals = useMemo(() => {
    const map = new Map<string, { pullup: number; muscleup: number }>();
    for (const w of filtered) {
      if (w.sport !== 'pullup' || !w.reps) continue;
      const item = map.get(w.date) ?? { pullup: 0, muscleup: 0 };
      if (w.pullupType === 'muscleup') item.muscleup += w.reps;
      else item.pullup += w.reps;
      map.set(w.date, item);
    }
    return map;
  }, [filtered]);

  return (
    <div className="page records-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">训练日志</p>
          <h1>运动记录</h1>
        </div>
        {workouts.length > 0 ? <span className="head-count">共 {workouts.length} 次</span> : null}
      </header>

      <div className="records-summary">
        <div className="records-summary-cell">
          <span>本月打卡</span>
          <strong>
            {stats.monthCount}
            <small>次</small>
          </strong>
        </div>
        <div className="records-summary-cell">
          <span>本月时长</span>
          <strong>
            {formatHours(stats.monthDurationMin)}
            <small>小时</small>
          </strong>
        </div>
        <div className="records-summary-cell">
          <span>本月消耗</span>
          <strong>
            {formatInt(stats.monthCalories)}
            <small>千卡</small>
          </strong>
        </div>
      </div>

      {workouts.length > 0 ? (
        <div className="chip-scroll" role="tablist" aria-label="按运动项目筛选">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`filter-chip ${filter === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilter('all')}
          >
            全部
            <span>{workouts.length}</span>
          </button>
          {visibleSports.map((id) => {
            const sport = sportConfig(id, customSports);
            const count = counts.get(id) ?? 0;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={filter === id}
                className={`filter-chip ${filter === id ? 'is-active' : ''}`}
                style={{ '--sc': sport.color } as CSSProperties}
                onClick={() => setFilter(id)}
              >
                <SportGlyph icon={sport.icon} size={15} />
                {sport.name}
                <span>{count}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <section className="pb-panel" aria-label="个人最好成绩">
        <div className="pb-panel-head">
          <div>
            <h2>个人最好成绩</h2>
            <p>PB · Personal Best，记录每个项目的最佳瞬间</p>
          </div>
          <span className="pb-panel-icon" aria-hidden="true">
            <Trophy size={17} />
          </span>
        </div>
        <div className={`pb-scroll ${filter !== 'all' ? 'is-single' : ''}`}>
          {personalBests.map((pb) => {
            const cfg = sportConfig(pb.sport, customSports);
            const [primary, ...rest] = pb.items;
            return (
              <article
                key={pb.sport}
                className={`pb-card ${pb.hasRecords ? '' : 'is-empty'}`}
                style={
                  {
                    '--sc': cfg.color,
                    '--sc-soft': cfg.soft,
                    '--sc-border': cfg.border,
                  } as CSSProperties
                }
              >
                <header className="pb-card-head">
                  <span className="pb-card-icon">
                    <SportGlyph icon={cfg.icon} size={16} />
                  </span>
                  <span className="pb-card-sport">{cfg.name}</span>
                  <span className="pb-tag">PB</span>
                </header>
                <div className="pb-main">
                  <span className="pb-main-label">{primary.label}</span>
                  <strong className="pb-main-value">{primary.value}</strong>
                  <span className="pb-main-date">
                    {primary.date ? `${formatMonthDay(primary.date)} 达成` : '暂无记录'}
                  </span>
                </div>
                {rest.length > 0 ? (
                  <ul className="pb-sub">
                    {rest.map((item) => (
                      <li key={item.key}>
                        <span>{item.label}</span>
                        <strong>{item.value}</strong>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>

      {workouts.length === 0 ? (
        <EmptyRecords
          title="还没有训练记录"
          desc="记录第一次训练，开启属于你的里程碑之旅。"
          actionLabel="记录第一次训练"
          onAdd={() => onOpenLog()}
        />
      ) : filtered.length === 0 && filter !== 'all' ? (
        <EmptyRecords
          title={`还没有${sportConfig(filter, customSports).name}记录`}
          desc={`完成一次${sportConfig(filter, customSports).name}训练后，记录会出现在这里。`}
          actionLabel={`记录${sportConfig(filter, customSports).name}`}
          onAdd={() => onOpenLog(filter)}
        />
      ) : (
        <div className="records-sections">
          {sections.map((section) => (
            <section className="month-section" key={section.month}>
              <div className="month-head">
                <h2>{formatMonthTitle(section.month)}</h2>
                <span>{section.total} 次打卡</span>
              </div>
              {section.days.map((day) => {
                const pullupDay = pullupDayTotals.get(day.date);
                return (
                  <div className="day-group" key={day.date}>
                    <div className="day-label">
                      <span className="day-label-date">
                        {formatMonthDay(day.date)} {weekdayShort(day.date)}
                      </span>
                      {day.date === today ? <span className="day-badge is-today">今天</span> : null}
                      {day.date === yesterday ? <span className="day-badge">昨天</span> : null}
                      {pullupDay && pullupDay.pullup > 0 ? (
                        <span className="day-badge day-pullup-total">
                          引体总量 {formatInt(pullupDay.pullup)} 个
                        </span>
                      ) : null}
                      {pullupDay && pullupDay.muscleup > 0 ? (
                        <span className="day-badge day-pullup-total">
                          双力臂 {formatInt(pullupDay.muscleup)} 个
                        </span>
                      ) : null}
                      <span className="day-rule" aria-hidden="true" />
                    </div>
                    <div className="workout-list">
                      {day.workouts.map((w) => (
                        <WorkoutCard
                          key={w.id}
                          workout={w}
                          customSports={customSports}
                          onClick={() => onOpenDetail(w.id)}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyRecords({
  title,
  desc,
  actionLabel,
  onAdd,
}: {
  title: string;
  desc: string;
  actionLabel: string;
  onAdd: () => void;
}) {
  return (
    <div className="empty-state">
      <div className="empty-art" aria-hidden="true">
        <svg viewBox="0 0 200 150">
          <circle cx="100" cy="78" r="64" fill="none" stroke="rgba(255,255,255,0.07)" />
          <circle
            cx="100"
            cy="78"
            r="45"
            fill="rgba(212,255,79,0.06)"
            stroke="rgba(212,255,79,0.3)"
            strokeDasharray="4 7"
          />
          <path
            d="M52 106 88 52l18 26 12-16 32 44"
            fill="none"
            stroke="#D4FF4F"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="142" cy="42" r="7" fill="#FF7A5C" />
          <path d="M40 124h120" stroke="rgba(255,255,255,0.14)" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </div>
      <h3>{title}</h3>
      <p>{desc}</p>
      <button type="button" className="btn btn-primary" onClick={onAdd}>
        <Plus size={18} />
        {actionLabel}
      </button>
    </div>
  );
}
