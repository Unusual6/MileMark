import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Activity, CalendarDays, Check } from 'lucide-react';
import type { BadgeStatus } from '../data/badges';
import {
  MOODS,
  SPORTS,
  SPORT_IDS,
  estimateCalories,
  inputNumberString,
} from '../data/sports';
import { addDays, isValidKey, todayKey } from '../lib/date';
import {
  avgSpeedKmh,
  cleanDecimalInput,
  cleanIntInput,
  formatInt,
  formatPace,
  pacePer100m,
  pacePerKm,
  trimNum,
} from '../lib/format';
import { actions, type WorkoutInput } from '../store/useAppState';
import {
  SWIM_STROKES,
  type MoodId,
  type SportId,
  type SwimStroke,
  type Workout,
} from '../types';
import { MoodGlyph, SportGlyph } from './glyphs';
import { Sheet } from './Sheet';

interface Props {
  initialSport?: SportId;
  editing?: Workout | null;
  onClose: () => void;
  onSaved: (payload: { mode: 'add' | 'edit'; workout: Workout; newBadges: BadgeStatus[] }) => void;
}

function toNum(s: string): number {
  const n = Number.parseFloat(s);
  return Number.isFinite(n) ? n : Number.NaN;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function optionalInt(s: string): number | undefined {
  if (!s) return undefined;
  const n = toNum(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
}

function optionalFloat(s: string): number | undefined {
  if (!s) return undefined;
  const n = toNum(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : undefined;
}

export function LogSheet({ initialSport, editing = null, onClose, onSaved }: Props) {
  const today = todayKey();
  const yesterday = addDays(today, -1);
  const defaultSport: SportId = editing?.sport ?? initialSport ?? 'run';

  const [sport, setSport] = useState<SportId>(defaultSport);
  const [date, setDate] = useState(editing?.date ?? today);
  const [distanceStr, setDistanceStr] = useState(() => {
    if (!editing || editing.distanceKm === undefined) return '';
    if (editing.sport === 'swim') return String(Math.round(editing.distanceKm * 1000));
    return inputNumberString(editing.distanceKm, 2);
  });
  const [durationStr, setDurationStr] = useState(() =>
    editing && editing.durationMin > 0 ? inputNumberString(editing.durationMin, 1) : '',
  );
  const [repsStr, setRepsStr] = useState(editing?.reps ? String(editing.reps) : '');
  const [setsStr, setSetsStr] = useState(editing?.sets ? String(editing.sets) : '');
  const [stroke, setStroke] = useState<SwimStroke>(editing?.stroke ?? '自由泳');
  const [maxSpeedStr, setMaxSpeedStr] = useState(
    editing?.maxSpeed ? inputNumberString(editing.maxSpeed, 1) : '',
  );
  const [dropStr, setDropStr] = useState(editing?.drop ? String(editing.drop) : '');
  const [resortStr, setResortStr] = useState(editing?.resort ?? '');
  const [elevationStr, setElevationStr] = useState(
    editing?.elevation ? String(editing.elevation) : '',
  );
  const [mood, setMood] = useState<MoodId>(editing?.mood ?? 'good');
  const [note, setNote] = useState(editing?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const meta = SPORTS[sport];
  const isPullup = sport === 'pullup';

  const durationPresets = useMemo(() => {
    if (sport === 'ski') return [120, 180, 240, 300];
    if (sport === 'pullup') return [8, 12, 15, 20];
    if (sport === 'swim') return [20, 30, 45, 60];
    return [30, 45, 60, 90];
  }, [sport]);

  const preview = useMemo<string[] | null>(() => {
    const dur = toNum(durationStr);
    if (isPullup) {
      const reps = toNum(repsStr);
      const sets = toNum(setsStr);
      if (!(reps > 0)) return null;
      const items: string[] = [];
      if (sets > 0) items.push(`每组平均 ${trimNum(reps / sets, 1)} 个`);
      const kcal = estimateCalories({
        id: 'preview',
        sport,
        date,
        durationMin: Number.isFinite(dur) && dur > 0 ? dur : 0,
        reps,
        sets: sets > 0 ? sets : undefined,
        mood,
        createdAt: 0,
      });
      items.push(`约消耗 ${formatInt(kcal)} 千卡`);
      return items;
    }
    const dist = toNum(distanceStr);
    if (!(dist > 0) || !(dur > 0)) return null;
    const km = sport === 'swim' ? dist / 1000 : dist;
    const items: string[] = [];
    if (sport === 'run') items.push(`配速 ${formatPace(pacePerKm(km, dur))}/km`);
    else if (sport === 'swim') items.push(`配速 ${formatPace(pacePer100m(km, dur))}/100m`);
    else if (sport === 'hike') items.push(`配速 ${formatPace(pacePerKm(km, dur))}/km`);
    else items.push(`均速 ${trimNum(avgSpeedKmh(km, dur), 1)} km/h`);
    const kcal = estimateCalories({
      id: 'preview',
      sport,
      date,
      durationMin: dur,
      distanceKm: km,
      mood,
      createdAt: 0,
    });
    items.push(`约消耗 ${formatInt(kcal)} 千卡`);
    return items;
  }, [date, distanceStr, durationStr, isPullup, mood, repsStr, setsStr, sport]);

  function clearError(key: string) {
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function changeSport(next: SportId) {
    if (editing || next === sport) return;
    setSport(next);
    setDistanceStr('');
    setDurationStr('');
    setRepsStr('');
    setSetsStr('');
    setMaxSpeedStr('');
    setDropStr('');
    setResortStr('');
    setElevationStr('');
    setStroke('自由泳');
    setErrors({});
  }

  function handleSubmit(e?: FormEvent) {
    e?.preventDefault();
    const errs: Record<string, string> = {};
    if (!isValidKey(date)) errs.date = '请选择训练日期';
    else if (date > today) errs.date = '训练日期不能晚于今天';

    const dur = toNum(durationStr);
    if (isPullup) {
      const reps = toNum(repsStr);
      const sets = toNum(setsStr);
      if (!repsStr || !(reps > 0)) errs.reps = '请输入完成的引体次数';
      else if (reps > 2000) errs.reps = '单次次数不能超过 2000 个';
      if (!setsStr || !(sets > 0)) errs.sets = '请输入完成组数';
      else if (sets > 200) errs.sets = '组数不能超过 200 组';
      else if (repsStr && reps > 0 && reps < sets) errs.reps = '总次数不能少于组数';
      if (durationStr) {
        if (!(dur > 0)) errs.duration = '请输入有效的训练时长';
        else if (dur > 1440) errs.duration = '训练时长不能超过 1440 分钟';
      }
    } else {
      const dist = toNum(distanceStr);
      if (!distanceStr || !(dist > 0)) {
        errs.distance = sport === 'swim' ? '请输入游泳距离（米）' : '请输入训练距离（公里）';
      } else if (dist > (sport === 'swim' ? 100000 : 1000)) {
        errs.distance = sport === 'swim' ? '距离不能超过 100,000 米' : '距离不能超过 1000 公里';
      }
      if (!durationStr || !(dur > 0)) errs.duration = '请输入训练时长';
      else if (dur > 1440) errs.duration = '训练时长不能超过 1440 分钟';
    }

    if (sport === 'ski') {
      if (maxSpeedStr) {
        const v = toNum(maxSpeedStr);
        if (!(v > 0) || v > 300) errs.maxSpeed = '请输入 1–300 之间的速度';
      }
      if (dropStr) {
        const v = toNum(dropStr);
        if (!(v > 0) || v > 10000) errs.drop = '请输入 1–10,000 之间的落差';
      }
    }
    if (sport === 'cycle' || sport === 'hike') {
      if (elevationStr) {
        const v = toNum(elevationStr);
        if (!(v > 0) || v > 10000) errs.elevation = '请输入 1–10,000 之间的爬升';
      }
    }
    if (note.length > 140) errs.note = '备注不能超过 140 字';

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      const order = ['date', 'distance', 'reps', 'sets', 'duration', 'maxSpeed', 'drop', 'elevation', 'note'];
      const first = order.find((k) => errs[k]);
      if (first) {
        document.getElementById(`field-${first}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    const base: WorkoutInput = {
      sport,
      date,
      mood,
      durationMin: isPullup && !durationStr ? 0 : Math.round(toNum(durationStr) * 10) / 10,
      note: note.trim() ? note.trim() : undefined,
    };

    let input: WorkoutInput;
    switch (sport) {
      case 'run':
        input = { ...base, distanceKm: round2(toNum(distanceStr)) };
        break;
      case 'swim':
        input = {
          ...base,
          distanceKm: Math.max(1, Math.round(toNum(distanceStr))) / 1000,
          stroke,
        };
        break;
      case 'ski':
        input = {
          ...base,
          distanceKm: round2(toNum(distanceStr)),
          maxSpeed: optionalFloat(maxSpeedStr),
          drop: optionalInt(dropStr),
          resort: resortStr.trim() ? resortStr.trim() : undefined,
        };
        break;
      case 'pullup':
        input = {
          ...base,
          reps: Math.round(toNum(repsStr)),
          sets: Math.round(toNum(setsStr)),
        };
        break;
      case 'cycle':
      case 'hike':
        input = {
          ...base,
          distanceKm: round2(toNum(distanceStr)),
          elevation: optionalInt(elevationStr),
        };
        break;
    }

    if (editing) {
      const res = actions.updateWorkout(editing.id, input);
      if (!res.workout) {
        setErrors({ form: '这条记录已不存在，请关闭后重试' });
        return;
      }
      onSaved({ mode: 'edit', workout: res.workout, newBadges: res.newBadges });
    } else {
      const res = actions.addWorkout(input);
      onSaved({ mode: 'add', workout: res.workout, newBadges: res.newBadges });
    }
  }

  const emptyHint = isPullup
    ? '填写次数与组数，自动计算每组平均与消耗'
    : sport === 'ski'
      ? '填写距离与时长，自动计算均速与消耗'
      : sport === 'cycle'
        ? '填写距离与时长，自动计算均速与消耗'
        : '填写距离与时长，自动计算配速与消耗';

  const sheetStyle = {
    '--c': meta.color,
    '--c-soft': meta.soft,
    '--c-border': meta.border,
  } as CSSProperties;

  return (
    <Sheet
      onClose={onClose}
      title={editing ? '编辑记录' : '记录训练'}
      subtitle={editing ? '调整这次训练的数据' : '每一次出发，都算数'}
      className="log-sheet"
      footer={
        <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => handleSubmit()}>
          <Check size={20} strokeWidth={2.6} />
          {editing ? '保存修改' : '完成打卡'}
        </button>
      }
    >
      <form className="log-form" style={sheetStyle} onSubmit={handleSubmit} noValidate>
        {errors.form ? <p className="form-banner-error">{errors.form}</p> : null}

        <div className="sport-picker" role="radiogroup" aria-label="运动项目">
          {SPORT_IDS.map((id) => {
            const s = SPORTS[id];
            const active = id === sport;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={Boolean(editing) && !active}
                className={`sport-pick ${active ? 'is-active' : ''}`}
                style={
                  {
                    '--sc': s.color,
                    '--sc-soft': s.soft,
                    '--sc-border': s.border,
                  } as CSSProperties
                }
                onClick={() => changeSport(id)}
              >
                <SportGlyph sport={id} size={17} />
                <span>{s.name}</span>
              </button>
            );
          })}
        </div>

        <div className="field" id="field-date">
          <span className="field-label">训练日期</span>
          <div className="date-row">
            <div className="date-quick">
              <button
                type="button"
                className={`chip ${date === today ? 'is-active' : ''}`}
                onClick={() => {
                  setDate(today);
                  clearError('date');
                }}
              >
                今天
              </button>
              <button
                type="button"
                className={`chip ${date === yesterday ? 'is-active' : ''}`}
                onClick={() => {
                  setDate(yesterday);
                  clearError('date');
                }}
              >
                昨天
              </button>
            </div>
            <label className="date-input-wrap">
              <CalendarDays size={16} />
              <input
                type="date"
                value={date}
                max={today}
                aria-label="选择训练日期"
                onChange={(e) => {
                  if (e.target.value) {
                    setDate(e.target.value);
                    clearError('date');
                  }
                }}
              />
            </label>
          </div>
          {errors.date ? <p className="field-error">{errors.date}</p> : null}
        </div>

        {isPullup ? (
          <div className="form-grid two">
            <div className="field" id="field-reps">
              <label className="field-label" htmlFor="f-reps">
                总次数 <span className="req">必填</span>
              </label>
              <div className={`num-input num-lg ${errors.reps ? 'has-error' : ''}`}>
                <input
                  id="f-reps"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0"
                  value={repsStr}
                  onChange={(e) => {
                    setRepsStr(cleanIntInput(e.target.value));
                    clearError('reps');
                  }}
                />
                <span className="unit">个</span>
              </div>
              {errors.reps ? <p className="field-error">{errors.reps}</p> : null}
            </div>
            <div className="field" id="field-sets">
              <label className="field-label" htmlFor="f-sets">
                完成组数 <span className="req">必填</span>
              </label>
              <div className={`num-input num-lg ${errors.sets ? 'has-error' : ''}`}>
                <input
                  id="f-sets"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0"
                  value={setsStr}
                  onChange={(e) => {
                    setSetsStr(cleanIntInput(e.target.value));
                    clearError('sets');
                  }}
                />
                <span className="unit">组</span>
              </div>
              {errors.sets ? <p className="field-error">{errors.sets}</p> : null}
            </div>
          </div>
        ) : (
          <div className="field" id="field-distance">
            <label className="field-label" htmlFor="f-distance">
              {sport === 'swim' ? '游泳距离' : '训练距离'} <span className="req">必填</span>
            </label>
            <div className={`num-input num-hero ${errors.distance ? 'has-error' : ''}`}>
              <input
                id="f-distance"
                inputMode="decimal"
                autoComplete="off"
                placeholder={sport === 'swim' ? '0' : '0.0'}
                value={distanceStr}
                onChange={(e) => {
                  setDistanceStr(cleanDecimalInput(e.target.value, sport === 'swim' ? 0 : 2));
                  clearError('distance');
                }}
              />
              <span className="unit">{sport === 'swim' ? '米' : '公里'}</span>
            </div>
            {errors.distance ? <p className="field-error">{errors.distance}</p> : null}
          </div>
        )}

        {sport === 'swim' ? (
          <div className="field">
            <span className="field-label">泳姿</span>
            <div className="seg-chips">
              {SWIM_STROKES.map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`chip ${stroke === st ? 'is-active' : ''}`}
                  onClick={() => setStroke(st)}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="field" id="field-duration">
          <label className="field-label" htmlFor="f-duration">
            训练时长 {isPullup ? <span className="opt">选填</span> : <span className="req">必填</span>}
          </label>
          <div className={`num-input num-md ${errors.duration ? 'has-error' : ''}`}>
            <input
              id="f-duration"
              inputMode="decimal"
              autoComplete="off"
              placeholder={isPullup ? '不填则按次数估算消耗' : '0'}
              value={durationStr}
              onChange={(e) => {
                setDurationStr(cleanDecimalInput(e.target.value, 1));
                clearError('duration');
              }}
            />
            <span className="unit">分钟</span>
          </div>
          <div className="preset-row">
            {durationPresets.map((p) => (
              <button
                key={p}
                type="button"
                className={`preset ${durationStr === String(p) ? 'is-active' : ''}`}
                onClick={() => {
                  setDurationStr(String(p));
                  clearError('duration');
                }}
              >
                {p} 分钟
              </button>
            ))}
          </div>
          {errors.duration ? <p className="field-error">{errors.duration}</p> : null}
        </div>

        {sport === 'ski' ? (
          <>
            <div className="form-grid two">
              <div className="field" id="field-maxSpeed">
                <label className="field-label" htmlFor="f-speed">
                  最高速度 <span className="opt">选填</span>
                </label>
                <div className={`num-input ${errors.maxSpeed ? 'has-error' : ''}`}>
                  <input
                    id="f-speed"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.0"
                    value={maxSpeedStr}
                    onChange={(e) => {
                      setMaxSpeedStr(cleanDecimalInput(e.target.value, 1));
                      clearError('maxSpeed');
                    }}
                  />
                  <span className="unit">km/h</span>
                </div>
                {errors.maxSpeed ? <p className="field-error">{errors.maxSpeed}</p> : null}
              </div>
              <div className="field" id="field-drop">
                <label className="field-label" htmlFor="f-drop">
                  垂直落差 <span className="opt">选填</span>
                </label>
                <div className={`num-input ${errors.drop ? 'has-error' : ''}`}>
                  <input
                    id="f-drop"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="0"
                    value={dropStr}
                    onChange={(e) => {
                      setDropStr(cleanIntInput(e.target.value));
                      clearError('drop');
                    }}
                  />
                  <span className="unit">米</span>
                </div>
                {errors.drop ? <p className="field-error">{errors.drop}</p> : null}
              </div>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="f-resort">
                雪场 <span className="opt">选填</span>
              </label>
              <input
                id="f-resort"
                className="text-input"
                type="text"
                autoComplete="off"
                placeholder="例如：万龙滑雪场"
                maxLength={30}
                value={resortStr}
                onChange={(e) => setResortStr(e.target.value)}
              />
            </div>
          </>
        ) : null}

        {sport === 'cycle' || sport === 'hike' ? (
          <div className="field" id="field-elevation">
            <label className="field-label" htmlFor="f-elev">
              累计爬升 <span className="opt">选填</span>
            </label>
            <div className={`num-input num-md ${errors.elevation ? 'has-error' : ''}`}>
              <input
                id="f-elev"
                inputMode="numeric"
                autoComplete="off"
                placeholder="0"
                value={elevationStr}
                onChange={(e) => {
                  setElevationStr(cleanIntInput(e.target.value));
                  clearError('elevation');
                }}
              />
              <span className="unit">米</span>
            </div>
            {errors.elevation ? <p className="field-error">{errors.elevation}</p> : null}
          </div>
        ) : null}

        <div className={`insight-strip ${preview ? 'has-preview' : ''}`}>
          <span className="insight-icon">
            <Activity size={17} />
          </span>
          {preview ? (
            <div className="insight-items">
              {preview.map((text, i) => (
                <span className="insight-item" key={text}>
                  {i > 0 ? <i className="insight-dot" aria-hidden="true" /> : null}
                  {text}
                </span>
              ))}
            </div>
          ) : (
            <span className="insight-placeholder">{emptyHint}</span>
          )}
        </div>

        <div className="field">
          <span className="field-label">训练感受</span>
          <div className="mood-row">
            {MOODS.map((m) => {
              const active = mood === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={active}
                  className={`mood-opt ${active ? 'is-active' : ''}`}
                  style={{ '--mc': m.color } as CSSProperties}
                  onClick={() => setMood(m.id)}
                >
                  <MoodGlyph mood={m.id} size={19} />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="field" id="field-note">
          <label className="field-label" htmlFor="f-note">
            训练笔记 <span className="opt">选填</span>
          </label>
          <textarea
            id="f-note"
            className={`text-area ${errors.note ? 'has-error' : ''}`}
            rows={3}
            maxLength={140}
            placeholder="记录一下今天的路线、状态或小突破…"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              clearError('note');
            }}
          />
          <div className="note-foot">
            <span className="field-error">{errors.note}</span>
            <span className="char-count">{note.length}/140</span>
          </div>
        </div>
      </form>
    </Sheet>
  );
}
