import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Activity, CalendarDays, Check, GripVertical, Plus, X } from 'lucide-react';
import type { BadgeStatus } from '../data/badges';
import {
  MOODS,
  PULLUP_VARIANTS,
  estimateCalories,
  inputNumberString,
  repsUnit,
  selectableSportIds,
  sportConfig,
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
  type CustomSport,
  type MoodId,
  type PullupType,
  type SportId,
  type SwimStroke,
  type Workout,
} from '../types';
import { CustomSportForm } from './CustomSportForm';
import { MoodGlyph, SportGlyph } from './glyphs';
import { Sheet } from './Sheet';

interface Props {
  initialSport?: SportId;
  editing?: Workout | null;
  customSports?: readonly CustomSport[];
  sportOrder?: readonly SportId[];
  workouts?: readonly Workout[];
  onClose: () => void;
  onSaved: (payload: { mode: 'add' | 'edit'; workout: Workout; newBadges: BadgeStatus[] }) => void;
}

const LONG_PRESS_MS = 420;
const MOVE_CANCEL_PX = 10;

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

function splitRepsToSets(reps: number, sets: number): number[] {
  const count = sets > 0 ? sets : 1;
  const base = Math.floor(reps / count);
  const rest = reps - base * count;
  return Array.from({ length: count }, (_, i) => Math.max(1, base + (i < rest ? 1 : 0)));
}

function initialSetReps(editing: Workout | null): string[] {
  if (editing && editing.sport === 'pullup') {
    if (editing.repSets && editing.repSets.length > 0) return editing.repSets.map(String);
    if (editing.reps && editing.reps > 0) {
      return splitRepsToSets(editing.reps, editing.sets ?? 1).map(String);
    }
  }
  return ['', '', ''];
}

export function LogSheet({
  initialSport,
  editing = null,
  customSports = [],
  sportOrder = [],
  workouts = [],
  onClose,
  onSaved,
}: Props) {
  const today = todayKey();
  const yesterday = addDays(today, -1);
  const defaultSport: SportId =
    editing?.sport ?? initialSport ?? selectableSportIds(customSports, sportOrder)[0];

  const [sport, setSport] = useState<SportId>(defaultSport);
  const [order, setOrder] = useState<SportId[]>(() => selectableSportIds(customSports, sportOrder));
  const [reordering, setReordering] = useState(false);
  const [draggingId, setDraggingId] = useState<SportId | null>(null);
  const orderRef = useRef<SportId[]>(order);
  const pressRef = useRef<{ id: SportId; x: number; y: number; timer: number } | null>(null);
  const dragRef = useRef<SportId | null>(null);
  const suppressClickRef = useRef(false);
  const [showForm, setShowForm] = useState(false);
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
  const [pullupType, setPullupType] = useState<PullupType>(editing?.pullupType ?? 'pullup');
  const [setReps, setSetReps] = useState<string[]>(() => initialSetReps(editing));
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

  const meta = sportConfig(sport, customSports);
  const metric = meta.metric;
  const isPullup = sport === 'pullup';
  const isSwim = sport === 'swim';
  const isSki = sport === 'ski';
  const isHike = sport === 'hike';

  const pickerIds = useMemo(() => {
    if (!order.includes(sport)) return [sport, ...order];
    return order;
  }, [order, sport]);

  useEffect(
    () => () => {
      if (pressRef.current) window.clearTimeout(pressRef.current.timer);
    },
    [],
  );

  const durationPresets = useMemo(() => {
    if (isSki) return [120, 180, 240, 300];
    if (isPullup) return [8, 12, 15, 20];
    if (isSwim) return [20, 30, 45, 60];
    if (metric === 'reps') return [8, 12, 15, 20];
    return [30, 45, 60, 90];
  }, [isPullup, isSki, isSwim, metric]);

  const pullupSetValues = useMemo(
    () =>
      setReps
        .map((s) => (s.trim() ? toNum(s) : Number.NaN))
        .filter((n) => Number.isFinite(n) && n > 0),
    [setReps],
  );
  const pullupTotal = pullupSetValues.reduce((sum, n) => sum + n, 0);
  const pullupDayExisting = useMemo(
    () =>
      workouts.reduce((sum, w) => {
        if (w.id === editing?.id) return sum;
        if (w.sport !== 'pullup' || w.date !== date) return sum;
        const variant = w.pullupType === 'muscleup' ? 'muscleup' : 'pullup';
        return variant === pullupType ? sum + (w.reps ?? 0) : sum;
      }, 0),
    [date, editing?.id, pullupType, workouts],
  );
  const pullupDayTotal = pullupDayExisting + pullupTotal;

  const preview = useMemo<string[] | null>(() => {
    const dur = toNum(durationStr);
    if (metric === 'reps') {
      const reps = isPullup ? pullupTotal : toNum(repsStr);
      const sets = isPullup ? pullupSetValues.length : toNum(setsStr);
      if (!(reps > 0)) return null;
      const items: string[] = [];
      if (isPullup) {
        items.push(`共 ${formatInt(reps)} 个（${sets} 组）`);
        items.push(`单组最多 ${formatInt(Math.max(...pullupSetValues))} 个`);
      } else if (sets > 0) {
        items.push(`每组平均 ${trimNum(reps / sets, 1)} ${repsUnit(sport)}`);
      }
      const kcal = estimateCalories(
        {
          id: 'preview',
          sport,
          date,
          durationMin: Number.isFinite(dur) && dur > 0 ? dur : 0,
          reps,
          sets: sets > 0 ? sets : undefined,
          mood,
          createdAt: 0,
        },
        customSports,
      );
      items.push(`约消耗 ${formatInt(kcal)} 千卡`);
      return items;
    }
    if (metric === 'duration') {
      if (!(dur > 0)) return null;
      const kcal = estimateCalories(
        { id: 'preview', sport, date, durationMin: dur, mood, createdAt: 0 },
        customSports,
      );
      return [`训练 ${trimNum(dur, 1)} 分钟`, `约消耗 ${formatInt(kcal)} 千卡`];
    }
    const dist = toNum(distanceStr);
    if (!(dist > 0) || !(dur > 0)) return null;
    const km = isSwim ? dist / 1000 : dist;
    const items: string[] = [];
    if (sport === 'run' || isHike) items.push(`配速 ${formatPace(pacePerKm(km, dur))}/km`);
    else if (isSwim) items.push(`配速 ${formatPace(pacePer100m(km, dur))}/100m`);
    else items.push(`均速 ${trimNum(avgSpeedKmh(km, dur), 1)} km/h`);
    const kcal = estimateCalories(
      { id: 'preview', sport, date, durationMin: dur, distanceKm: km, mood, createdAt: 0 },
      customSports,
    );
    items.push(`约消耗 ${formatInt(kcal)} 千卡`);
    return items;
  }, [
    customSports,
    date,
    distanceStr,
    durationStr,
    isHike,
    isPullup,
    isSwim,
    metric,
    mood,
    pullupSetValues,
    pullupTotal,
    repsStr,
    setsStr,
    sport,
  ]);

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
    setShowForm(false);
    setDistanceStr('');
    setDurationStr('');
    setRepsStr('');
    setSetsStr('');
    setMaxSpeedStr('');
    setDropStr('');
    setResortStr('');
    setElevationStr('');
    setStroke('自由泳');
    setPullupType('pullup');
    setSetReps(['', '', '']);
    setErrors({});
  }

  function applyOrder(next: SportId[]) {
    orderRef.current = next;
    setOrder(next);
    actions.setSportOrder(next);
  }

  function moveSport(id: SportId, targetId: SportId) {
    const prev = orderRef.current;
    const from = prev.indexOf(id);
    const to = prev.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) return;
    const next = [...prev];
    next.splice(from, 1);
    next.splice(to, 0, id);
    applyOrder(next);
  }

  function clearPress() {
    if (pressRef.current) {
      window.clearTimeout(pressRef.current.timer);
      pressRef.current = null;
    }
  }

  function exitReorder() {
    clearPress();
    dragRef.current = null;
    suppressClickRef.current = false;
    setDraggingId(null);
    setReordering(false);
  }

  function handlePickerPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (editing) return;
    const chip = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-sport-id]');
    const id = chip?.dataset.sportId as SportId | undefined;
    if (!chip || !id) return;
    if (reordering) {
      e.preventDefault();
      dragRef.current = id;
      setDraggingId(id);
      return;
    }
    suppressClickRef.current = false;
    clearPress();
    const timer = window.setTimeout(() => {
      pressRef.current = null;
      suppressClickRef.current = true;
      dragRef.current = id;
      setDraggingId(id);
      setReordering(true);
    }, LONG_PRESS_MS);
    pressRef.current = { id, x: e.clientX, y: e.clientY, timer };
  }

  function handlePickerPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (pressRef.current) {
      const dx = e.clientX - pressRef.current.x;
      const dy = e.clientY - pressRef.current.y;
      if (dx * dx + dy * dy > MOVE_CANCEL_PX * MOVE_CANCEL_PX) clearPress();
      return;
    }
    const dragging = dragRef.current;
    if (!dragging || !reordering) return;
    e.preventDefault();
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const chip = el?.closest<HTMLElement>('[data-sport-id]');
    const targetId = chip?.dataset.sportId as SportId | undefined;
    if (targetId && targetId !== dragging) moveSport(dragging, targetId);
  }

  function handlePickerPointerEnd() {
    clearPress();
    dragRef.current = null;
    setDraggingId(null);
  }

  function addSportToOrder(id: SportId) {
    if (orderRef.current.includes(id)) return;
    applyOrder([...orderRef.current, id]);
  }

  function handleSubmit(e?: FormEvent) {
    e?.preventDefault();
    const errs: Record<string, string> = {};
    if (!isValidKey(date)) errs.date = '请选择训练日期';
    else if (date > today) errs.date = '训练日期不能晚于今天';

    const dur = toNum(durationStr);
    let pullupGroups: number[] = [];
    if (metric === 'reps') {
      if (isPullup) {
        let rowError: string | undefined;
        for (let i = 0; i < setReps.length; i += 1) {
          const raw = setReps[i].trim();
          if (!raw) continue;
          const n = toNum(raw);
          if (!(n > 0)) {
            rowError = `第 ${i + 1} 组次数需大于 0`;
            break;
          }
          if (n > 2000) {
            rowError = '单组次数不能超过 2000 个';
            break;
          }
          pullupGroups.push(Math.round(n));
        }
        if (rowError) errs.reps = rowError;
        else if (pullupGroups.length === 0) {
          errs.reps =
            pullupType === 'muscleup' ? '请至少填写一组双力臂次数' : '请至少填写一组引体次数';
        } else if (pullupGroups.length > 200) {
          errs.reps = '组数不能超过 200 组';
        } else if (pullupGroups.reduce((sum, n) => sum + n, 0) > 2000) {
          errs.reps = '当日总量不能超过 2000 个';
        }
      } else {
        const reps = toNum(repsStr);
        const sets = toNum(setsStr);
        if (!repsStr || !(reps > 0)) {
          errs.reps = '请输入完成的总次数';
        } else if (reps > 2000) {
          errs.reps = '单次次数不能超过 2000 次';
        }
        if (setsStr) {
          if (!(sets > 0)) errs.sets = '请输入有效的组数';
          else if (sets > 200) errs.sets = '组数不能超过 200 组';
          else if (repsStr && reps > 0 && reps < sets) errs.reps = '总次数不能少于组数';
        }
      }
      if (durationStr) {
        if (!(dur > 0)) errs.duration = '请输入有效的训练时长';
        else if (dur > 1440) errs.duration = '训练时长不能超过 1440 分钟';
      }
    } else if (metric === 'duration') {
      if (!durationStr || !(dur > 0)) errs.duration = '请输入训练时长';
      else if (dur > 1440) errs.duration = '训练时长不能超过 1440 分钟';
    } else {
      const dist = toNum(distanceStr);
      if (!distanceStr || !(dist > 0)) {
        errs.distance = isSwim ? '请输入游泳距离（米）' : '请输入训练距离（公里）';
      } else if (dist > (isSwim ? 100000 : 1000)) {
        errs.distance = isSwim ? '距离不能超过 100,000 米' : '距离不能超过 1000 公里';
      }
      if (!durationStr || !(dur > 0)) errs.duration = '请输入训练时长';
      else if (dur > 1440) errs.duration = '训练时长不能超过 1440 分钟';
    }

    if (isSki) {
      if (maxSpeedStr) {
        const v = toNum(maxSpeedStr);
        if (!(v > 0) || v > 300) errs.maxSpeed = '请输入 1–300 之间的速度';
      }
      if (dropStr) {
        const v = toNum(dropStr);
        if (!(v > 0) || v > 10000) errs.drop = '请输入 1–10,000 之间的落差';
      }
    }
    if (isHike || sport === 'cycle') {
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
      durationMin: metric === 'reps' && !durationStr ? 0 : Math.round(toNum(durationStr) * 10) / 10,
      note: note.trim() ? note.trim() : undefined,
    };

    let input: WorkoutInput;
    if (metric === 'reps') {
      if (isPullup) {
        input = {
          ...base,
          reps: pullupGroups.reduce((sum, n) => sum + n, 0),
          sets: pullupGroups.length,
          repSets: pullupGroups,
          ...(pullupType === 'muscleup' ? { pullupType: 'muscleup' as const } : {}),
        };
      } else {
        const setsVal = optionalInt(setsStr);
        input = {
          ...base,
          reps: Math.round(toNum(repsStr)),
          ...(setsVal !== undefined ? { sets: setsVal } : {}),
        };
      }
    } else if (metric === 'duration') {
      input = base;
    } else if (isSki) {
      input = {
        ...base,
        distanceKm: round2(toNum(distanceStr)),
        maxSpeed: optionalFloat(maxSpeedStr),
        drop: optionalInt(dropStr),
        resort: resortStr.trim() ? resortStr.trim() : undefined,
      };
    } else if (isSwim) {
      input = {
        ...base,
        distanceKm: Math.max(1, Math.round(toNum(distanceStr))) / 1000,
        stroke,
      };
    } else if (isHike || sport === 'cycle') {
      input = {
        ...base,
        distanceKm: round2(toNum(distanceStr)),
        elevation: optionalInt(elevationStr),
      };
    } else {
      input = { ...base, distanceKm: round2(toNum(distanceStr)) };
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

  const emptyHint =
    metric === 'reps'
      ? isPullup
        ? '按组填写次数，自动汇总本次与当日总量'
        : '填写次数（可选组数），自动计算每组平均与消耗'
      : metric === 'duration'
        ? '填写训练时长，自动估算消耗'
        : sport === 'run' || isSwim || isHike
          ? '填写距离与时长，自动计算配速与消耗'
          : '填写距离与时长，自动计算均速与消耗';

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

        {reordering ? (
          <div className="sport-reorder-bar">
            <span className="sport-reorder-hint">
              <GripVertical size={14} />
              按住标签拖动调整顺序
            </span>
            <button type="button" className="sport-reorder-done" onClick={exitReorder}>
              完成
            </button>
          </div>
        ) : !editing ? (
          <p className="sport-picker-tip">长按标签可调整运动顺序</p>
        ) : null}

        <div
          className={`sport-picker ${reordering ? 'is-reordering' : ''}`}
          role="radiogroup"
          aria-label="运动项目"
          onPointerDown={handlePickerPointerDown}
          onPointerMove={handlePickerPointerMove}
          onPointerUp={handlePickerPointerEnd}
          onPointerCancel={handlePickerPointerEnd}
          onContextMenu={(e) => e.preventDefault()}
        >
          {pickerIds.map((id) => {
            const s = sportConfig(id, customSports);
            const active = id === sport;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={Boolean(editing) && !active}
                data-sport-id={id}
                className={`sport-pick ${active ? 'is-active' : ''} ${
                  reordering ? 'is-reorder' : ''
                } ${draggingId === id ? 'is-dragging' : ''}`}
                style={
                  {
                    '--sc': s.color,
                    '--sc-soft': s.soft,
                    '--sc-border': s.border,
                  } as CSSProperties
                }
                onClick={() => {
                  if (suppressClickRef.current) {
                    suppressClickRef.current = false;
                    return;
                  }
                  if (reordering) return;
                  changeSport(id);
                }}
              >
                {reordering ? (
                  <GripVertical size={15} className="sport-pick-grip" aria-hidden="true" />
                ) : (
                  <SportGlyph icon={s.icon} size={17} />
                )}
                <span>{s.name}</span>
              </button>
            );
          })}
          {!editing && !reordering ? (
            <button
              type="button"
              className={`sport-pick sport-pick-add ${showForm ? 'is-active' : ''}`}
              aria-expanded={showForm}
              onClick={() => {
                setShowForm((v) => !v);
                setErrors({});
              }}
            >
              <Plus size={17} />
              <span>自定义</span>
            </button>
          ) : null}
        </div>

        {showForm && !editing ? (
          <div className="custom-inline">
            <CustomSportForm
              customSports={customSports}
              submitLabel="创建并使用"
              onCancel={() => setShowForm(false)}
              onCreated={(s) => {
                addSportToOrder(s.id);
                changeSport(s.id);
              }}
            />
          </div>
        ) : null}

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
          <div className="field">
            <span className="field-label">动作类型</span>
            <div className="seg-chips">
              {PULLUP_VARIANTS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={pullupType === v.id}
                  className={`chip ${pullupType === v.id ? 'is-active' : ''}`}
                  onClick={() => setPullupType(v.id)}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {isPullup ? (
          <div className="field" id="field-reps">
            <span className="field-label">
              每组次数 <span className="req">必填</span>
            </span>
            <div className="set-list">
              {setReps.map((val, idx) => (
                <div className="set-row" key={idx}>
                  <span className="set-index">第 {idx + 1} 组</span>
                  <div className={`num-input ${errors.reps ? 'has-error' : ''}`}>
                    <input
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="0"
                      aria-label={`第 ${idx + 1} 组次数`}
                      value={val}
                      onChange={(e) => {
                        const next = [...setReps];
                        next[idx] = cleanIntInput(e.target.value);
                        setSetReps(next);
                        clearError('reps');
                      }}
                    />
                    <span className="unit">个</span>
                  </div>
                  <button
                    type="button"
                    className="set-remove"
                    aria-label={`删除第 ${idx + 1} 组`}
                    disabled={setReps.length <= 1}
                    onClick={() => {
                      setSetReps((prev) => prev.filter((_, i) => i !== idx));
                      clearError('reps');
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
            <div className="set-foot">
              <button
                type="button"
                className="set-add"
                onClick={() => {
                  setSetReps((prev) => [...prev, '']);
                  clearError('reps');
                }}
              >
                <Plus size={15} />
                添加一组
              </button>
              <span className={`set-summary ${pullupTotal > 0 ? 'has-value' : ''}`}>
                本次 <strong>{formatInt(pullupTotal)}</strong> 个 · 当日总量{' '}
                <strong>{formatInt(pullupDayTotal)}</strong> 个
              </span>
            </div>
            {errors.reps ? <p className="field-error">{errors.reps}</p> : null}
          </div>
        ) : metric === 'reps' ? (
          <div className="form-grid two">
            <div className="field" id="field-reps">
              <label className="field-label" htmlFor="f-reps">
                {isPullup ? '总次数' : '完成次数'} <span className="req">必填</span>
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
                <span className="unit">{repsUnit(sport)}</span>
              </div>
              {errors.reps ? <p className="field-error">{errors.reps}</p> : null}
            </div>
            <div className="field" id="field-sets">
              <label className="field-label" htmlFor="f-sets">
                完成组数 {isPullup ? <span className="req">必填</span> : <span className="opt">选填</span>}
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
        ) : metric === 'distance' ? (
          <div className="field" id="field-distance">
            <label className="field-label" htmlFor="f-distance">
              {isSwim ? '游泳距离' : '训练距离'} <span className="req">必填</span>
            </label>
            <div className={`num-input num-hero ${errors.distance ? 'has-error' : ''}`}>
              <input
                id="f-distance"
                inputMode="decimal"
                autoComplete="off"
                placeholder={isSwim ? '0' : '0.0'}
                value={distanceStr}
                onChange={(e) => {
                  setDistanceStr(cleanDecimalInput(e.target.value, isSwim ? 0 : 2));
                  clearError('distance');
                }}
              />
              <span className="unit">{isSwim ? '米' : '公里'}</span>
            </div>
            {errors.distance ? <p className="field-error">{errors.distance}</p> : null}
          </div>
        ) : null}

        {isSwim ? (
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
            训练时长 {metric === 'reps' ? <span className="opt">选填</span> : <span className="req">必填</span>}
          </label>
          <div className={`num-input num-md ${errors.duration ? 'has-error' : ''}`}>
            <input
              id="f-duration"
              inputMode="decimal"
              autoComplete="off"
              placeholder={metric === 'reps' ? '不填则按次数估算消耗' : '0'}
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

        {isSki ? (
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

        {isHike || sport === 'cycle' ? (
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
