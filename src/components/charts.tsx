import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { formatSportTotal, repsUnit, sportConfig } from '../data/sports';
import { addDays, formatDuration, formatMonthDay, todayKey, weekdayShort } from '../lib/date';
import { formatInt, trimNum } from '../lib/format';
import {
  buildHeatmap,
  heatmapWeeksFor,
  summarizeDay,
  type DaySportSummary,
  type HeatLevel,
  type MonthlyPoint,
} from '../lib/stats';
import type { CustomSport, Workout } from '../types';
import { SportGlyph } from './glyphs';

// ── 本周进度环 ────────────────────────────────────────────

export function WeeklyRing({
  count,
  goal,
  size = 96,
  stroke = 8,
}: {
  count: number;
  goal: number;
  size?: number;
  stroke?: number;
}) {
  const id = useId().replace(/:/g, '');
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ratio = Math.min(1, Math.max(0, count / Math.max(1, goal)));

  return (
    <div className="weekly-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id={`rg-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ECFF9C" />
            <stop offset="1" stopColor="#B9F43C" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.09)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#rg-${id})`}
          strokeWidth={stroke}
          strokeLinecap={ratio > 0 ? 'round' : 'butt'}
          strokeDasharray={`${c * ratio} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="ring-progress"
        />
      </svg>
      <div className="weekly-ring-center">
        <span className="weekly-ring-num">{count}</span>
        <span className="weekly-ring-goal">/{goal}</span>
      </div>
    </div>
  );
}

// ── 项目分布环图 ──────────────────────────────────────────

export interface DonutDatum {
  id: string;
  name: string;
  color: string;
  sessions: number;
}

export function Donut({
  data,
  total,
  size = 148,
  stroke = 18,
}: {
  data: DonutDatum[];
  total: number;
  size?: number;
  stroke?: number;
}) {
  const r = (size - stroke) / 2 - 2;
  const c = 2 * Math.PI * r;
  let acc = 0;
  const segments = data.map((d) => {
    const share = total > 0 ? d.sessions / total : 0;
    const rawLen = share * c;
    const gap = data.length > 1 ? Math.min(3.5, rawLen * 0.25) : 0;
    const seg = {
      ...d,
      dash: Math.max(rawLen - gap, 0.8),
      offset: -acc,
    };
    acc += rawLen;
    return seg;
  });

  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={stroke}
        />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {segments.map((s) => (
            <circle
              key={s.id}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={stroke}
              strokeDasharray={`${s.dash} ${c - s.dash}`}
              strokeDashoffset={s.offset}
              strokeLinecap="butt"
            />
          ))}
        </g>
      </svg>
      <div className="donut-center">
        <span className="donut-num">{total}</span>
        <span className="donut-label">总打卡</span>
      </div>
    </div>
  );
}

// ── 近 6 个月柱状图 ───────────────────────────────────────

export function MonthlyBars({ points }: { points: MonthlyPoint[] }) {
  const max = Math.max(1, ...points.map((p) => p.count));
  return (
    <div className="monthly-bars" role="img" aria-label="近 6 个月打卡次数">
      {points.map((p, i) => {
        const isCurrent = i === points.length - 1;
        const heightPct = p.count > 0 ? Math.max(10, (p.count / max) * 100) : 0;
        return (
          <div className="bar-col" key={p.month}>
            <span className={`bar-value ${isCurrent ? 'is-current' : ''}`}>{p.count}</span>
            <div className="bar-track">
              {p.count > 0 ? (
                <span
                  className={`bar-fill ${isCurrent ? 'is-current' : ''}`}
                  style={{ height: `${heightPct}%` }}
                />
              ) : (
                <span className="bar-zero" />
              )}
            </div>
            <span className={`bar-label ${isCurrent ? 'is-current' : ''}`}>{p.label}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── 训练热力图 ────────────────────────────────────────────

const MINI_WEEKDAYS = ['一', '', '三', '', '五', '', '日'];
const LEVELS: HeatLevel[] = [0, 1, 2, 3, 4];

/** 单日分项目摘要：保留原单位，并追加时长（时长项目不重复展示） */
function sportDayText(s: DaySportSummary, customSports: readonly CustomSport[]): string {
  const cfg = sportConfig(s.sport, customSports);
  const text = formatSportTotal(
    s.sport,
    { distanceKm: s.distanceKm, totalReps: s.reps, durationMin: s.durationMin },
    customSports,
  );
  if (cfg.metric === 'duration' || s.durationMin <= 0) return text;
  return `${text} · ${formatDuration(s.durationMin)}`;
}

export function Heatmap({
  workouts,
  weeks = 18,
  customSports = [],
  today = todayKey(),
}: {
  workouts: Workout[];
  weeks?: number;
  customSports?: readonly CustomSport[];
  today?: string;
}) {
  // 固定窗口之外更早的打卡自动向前扩展周数，保证历史月份也能看到
  const totalWeeks = useMemo(
    () => heatmapWeeksFor(workouts, weeks, today),
    [workouts, weeks, today],
  );
  const data = useMemo(
    () => buildHeatmap(workouts, totalWeeks, today),
    [workouts, totalWeeks, today],
  );
  const [selected, setSelected] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // 默认滚动到最右侧（最近的日期）
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [totalWeeks]);

  const range = useMemo(() => {
    const first = data.columns[0]?.days[0]?.date;
    if (!first) return '';
    const a = first.slice(0, 7).replace('-', '.');
    const b = today.slice(0, 7).replace('-', '.');
    return a === b ? a : `${a} – ${b}`;
  }, [data.columns, today]);

  const caption = useMemo(
    () => `${range} · 活跃 ${data.activeDays} 天`,
    [range, data.activeDays],
  );

  const dayDetail = useMemo(() => {
    if (!selected) return null;
    const summary = summarizeDay(workouts, selected, customSports);
    const repSports = summary.sports.filter(
      (s) => sportConfig(s.sport, customSports).metric === 'reps',
    );
    // 仅引体向上时用「个」，其余次数项目用「次」
    const repUnit = repSports.length === 1 ? repsUnit(repSports[0].sport) : '次';
    return { date: selected, summary, repUnit };
  }, [customSports, selected, workouts]);

  const cells = data.columns.flatMap((col) => col.days);

  return (
    <div className="heatmap">
      <div className="heatmap-body">
        <div className="heatmap-weekdays" aria-hidden="true">
          {MINI_WEEKDAYS.map((label, i) => (
            <span key={i}>{label}</span>
          ))}
        </div>
        <div className="heatmap-main" ref={scrollRef}>
          <div className="heatmap-scroll">
            <div
              className="heatmap-months"
              style={{ gridTemplateColumns: `repeat(${totalWeeks}, var(--heat-cell))` }}
              aria-hidden="true"
            >
              {data.labels.map((l) => (
                <span
                  key={`${l.index}-${l.text}`}
                  style={{
                    gridColumn: `${l.index + 1} / span ${l.index >= totalWeeks - 1 ? 1 : 2}`,
                  }}
                >
                  {l.text}
                </span>
              ))}
            </div>
            <div
              className="heatmap-grid"
              style={{ gridTemplateColumns: `repeat(${totalWeeks}, var(--heat-cell))` }}
            >
              {cells.map((cell) => {
                const cellSports = cell.sports;
                return (
                  <button
                    key={cell.date}
                    type="button"
                    disabled={cell.isFuture}
                    className={`heat-cell level-${cell.level} ${cell.isFuture ? 'is-future' : ''} ${
                      selected === cell.date ? 'is-selected' : ''
                    }`}
                    aria-label={`${formatMonthDay(cell.date)}，${
                      cell.sessions > 0 ? `${cell.sessions} 次训练` : '休息日'
                    }`}
                    onClick={() => setSelected((prev) => (prev === cell.date ? null : cell.date))}
                  >
                    {cellSports.length > 0 ? (
                      <span className="heat-cell-icons" aria-hidden="true">
                        {cellSports.map((id) => {
                          const cfg = sportConfig(id, customSports);
                          return (
                            <span
                              key={id}
                              className="heat-sport"
                              style={{ '--sc': cfg.color } as CSSProperties}
                            >
                              <SportGlyph
                                icon={cfg.icon}
                                size={cellSports.length >= 3 ? 7 : cellSports.length === 2 ? 9 : 14}
                                strokeWidth={2.4}
                              />
                            </span>
                          );
                        })}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      {dayDetail ? (
        <div className="heat-day" aria-live="polite">
          <div className="heat-day-head">
            <span className="heat-day-title">
              {formatMonthDay(dayDetail.date)} {weekdayShort(dayDetail.date)}
              {dayDetail.date === today ? (
                <span className="heat-day-badge">今天</span>
              ) : dayDetail.date === addDays(today, -1) ? (
                <span className="heat-day-badge is-yesterday">昨天</span>
              ) : null}
            </span>
            <span className="heat-day-count">
              {dayDetail.summary.sessions > 0
                ? `${dayDetail.summary.sessions} 次打卡`
                : '休息日'}
            </span>
          </div>
          {dayDetail.summary.sessions > 0 ? (
            <>
              <div className="heat-day-lines">
                {dayDetail.summary.sports.map((s) => {
                  const cfg = sportConfig(s.sport, customSports);
                  return (
                    <div
                      className="heat-day-line"
                      key={s.sport}
                      style={{ '--sc': cfg.color } as CSSProperties}
                    >
                      <SportGlyph icon={cfg.icon} size={14} />
                      <strong>{cfg.name}</strong>
                      <span>{sportDayText(s, customSports)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="heat-day-metrics">
                {dayDetail.summary.reps > 0 ? (
                  <div className="heat-day-metric">
                    <small>总次数</small>
                    <strong>
                      {formatInt(dayDetail.summary.reps)}
                      <i>{dayDetail.repUnit}</i>
                    </strong>
                  </div>
                ) : null}
                {dayDetail.summary.distanceKm > 0 ? (
                  <div className="heat-day-metric">
                    <small>总距离</small>
                    <strong>
                      {trimNum(dayDetail.summary.distanceKm, 2)}
                      <i>km</i>
                    </strong>
                  </div>
                ) : null}
                <div className="heat-day-metric is-text">
                  <small>总时长</small>
                  <strong>{formatDuration(dayDetail.summary.durationMin)}</strong>
                </div>
                {dayDetail.summary.calories > 0 ? (
                  <div className="heat-day-metric">
                    <small>消耗</small>
                    <strong>
                      {formatInt(dayDetail.summary.calories)}
                      <i>千卡</i>
                    </strong>
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <p className="heat-day-rest">这一天没有训练记录，好好休息。</p>
          )}
        </div>
      ) : null}
      <div className="heatmap-foot">
        <span className="heatmap-caption">{caption}</span>
        <span className="heatmap-legend" aria-hidden="true">
          少
          {LEVELS.map((lv) => (
            <i key={lv} className={`heat-swatch level-${lv}`} />
          ))}
          多
        </span>
      </div>
    </div>
  );
}

// ── 通用进度条 ────────────────────────────────────────────

export function ProgressBar({
  value,
  color,
  className = '',
  style,
}: {
  value: number;
  color?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={`bar ${className}`} style={style}>
      <span style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />
    </div>
  );
}
