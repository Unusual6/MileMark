import { maxSetReps, repsUnit, selectableSportIds, sportConfig } from '../data/sports';
import type { CustomSport, SportId, Workout } from '../types';
import { formatDuration } from './date';
import { avgSpeedKmh, formatInt, formatPace, pacePer100m, pacePerKm, trimNum } from './format';

export interface PersonalBestItem {
  key: string;
  label: string;
  /** 已格式化的成绩，暂无记录时为「—」 */
  value: string;
  /** 达成日期 YYYY-MM-DD，暂无记录时缺省 */
  date?: string;
}

export interface SportPersonalBest {
  sport: SportId;
  hasRecords: boolean;
  sessions: number;
  /** 第一个为主 PB，其余为分项 PB */
  items: PersonalBestItem[];
}

interface Best {
  value: number;
  date: string;
}

const EMPTY = '—';

function better(
  workouts: readonly Workout[],
  valueOf: (w: Workout) => number | undefined,
  mode: 'max' | 'min',
): Best | null {
  let best: Best | null = null;
  for (const w of workouts) {
    const v = valueOf(w);
    if (v === undefined || !Number.isFinite(v) || v <= 0) continue;
    const wins =
      !best ||
      (mode === 'max' ? v > best.value : v < best.value) ||
      (v === best.value && w.date < best.date);
    if (wins) best = { value: v, date: w.date };
  }
  return best;
}

function pbItem(
  key: string,
  label: string,
  best: Best | null,
  format: (v: number) => string,
): PersonalBestItem {
  return best
    ? { key, label, value: format(best.value), date: best.date }
    : { key, label, value: EMPTY };
}

function kmText(v: number): string {
  return `${trimNum(v, 2)} km`;
}

function repsText(v: number): string {
  return `${Number.isInteger(v) ? formatInt(v) : trimNum(v, 1)} 个`;
}

/** 同一天同一类引体的总容量最大值（当天多次记录合并计算，平手取更早日期） */
function bestDayVolume(workouts: readonly Workout[]): Best | null {
  const totals = new Map<string, number>();
  for (const w of workouts) {
    if (!w.reps || w.reps <= 0) continue;
    totals.set(w.date, (totals.get(w.date) ?? 0) + w.reps);
  }
  let best: Best | null = null;
  for (const [date, value] of totals) {
    if (!best || value > best.value || (value === best.value && date < best.date)) {
      best = { value, date };
    }
  }
  return best;
}

function distanceItem(workouts: readonly Workout[], key = 'distance'): PersonalBestItem {
  return pbItem(key, '最远距离', better(workouts, (w) => w.distanceKm, 'max'), kmText);
}

function durationItem(workouts: readonly Workout[], key = 'duration'): PersonalBestItem {
  return pbItem(key, '最长时长', better(workouts, (w) => w.durationMin, 'max'), formatDuration);
}

function elevationItem(workouts: readonly Workout[], key = 'elevation'): PersonalBestItem {
  return pbItem(key, '最大爬升', better(workouts, (w) => w.elevation, 'max'), (v) => `${formatInt(v)} m`);
}

function buildSportPB(
  sport: SportId,
  workouts: readonly Workout[],
  customSports: readonly CustomSport[],
): SportPersonalBest {
  const items: PersonalBestItem[] = [];
  switch (sport) {
    case 'swim': {
      items.push(
        pbItem(
          'distance',
          '最远距离',
          better(workouts, (w) => w.distanceKm, 'max'),
          (v) => `${formatInt(v * 1000)} 米`,
        ),
        pbItem(
          'pace',
          '最快配速',
          better(workouts, (w) => pacePer100m(w.distanceKm ?? 0, w.durationMin), 'min'),
          (v) => `${formatPace(v)}/100m`,
        ),
        durationItem(workouts),
      );
      break;
    }
    case 'ski': {
      items.push(
        pbItem(
          'maxSpeed',
          '最高速度',
          better(workouts, (w) => w.maxSpeed, 'max'),
          (v) => `${trimNum(v, 1)} km/h`,
        ),
        distanceItem(workouts),
        pbItem(
          'drop',
          '最大落差',
          better(workouts, (w) => w.drop, 'max'),
          (v) => `${formatInt(v)} m`,
        ),
      );
      break;
    }
    case 'pullup': {
      const normal = workouts.filter((w) => w.pullupType !== 'muscleup');
      const muscleUp = workouts.filter((w) => w.pullupType === 'muscleup');
      items.push(
        pbItem('dayVolume', '当天总容量', bestDayVolume(normal), repsText),
        pbItem('maxSet', '单组最多', better(normal, maxSetReps, 'max'), repsText),
        pbItem('muscleUpDayVolume', '双力臂当天总容量', bestDayVolume(muscleUp), repsText),
        pbItem('muscleUpMaxSet', '双力臂单组', better(muscleUp, maxSetReps, 'max'), repsText),
      );
      break;
    }
    case 'hike': {
      items.push(distanceItem(workouts), elevationItem(workouts), durationItem(workouts));
      break;
    }
    case 'run': {
      items.push(
        distanceItem(workouts),
        pbItem(
          'pace',
          '最快配速',
          better(workouts, (w) => pacePerKm(w.distanceKm ?? 0, w.durationMin), 'min'),
          (v) => `${formatPace(v)}/km`,
        ),
        durationItem(workouts),
      );
      break;
    }
    case 'cycle': {
      items.push(distanceItem(workouts), elevationItem(workouts), durationItem(workouts));
      break;
    }
    default: {
      const metric = sportConfig(sport, customSports).metric;
      if (metric === 'reps') {
        const unit = repsUnit(sport);
        items.push(
          pbItem(
            'maxReps',
            '单次最多',
            better(workouts, (w) => w.reps, 'max'),
            (v) => `${formatInt(v)} ${unit}`,
          ),
          pbItem(
            'maxSetReps',
            '每组最多',
            better(workouts, (w) => (w.sets && w.reps ? w.reps / w.sets : undefined), 'max'),
            (v) => `${trimNum(v, 1)} ${unit}`,
          ),
          durationItem(workouts),
        );
      } else if (metric === 'distance') {
        items.push(
          distanceItem(workouts),
          pbItem(
            'speed',
            '最快均速',
            better(workouts, (w) => avgSpeedKmh(w.distanceKm ?? 0, w.durationMin), 'max'),
            (v) => `${trimNum(v, 1)} km/h`,
          ),
          durationItem(workouts),
        );
      } else {
        items.push(durationItem(workouts));
      }
      break;
    }
  }

  return {
    sport,
    hasRecords: workouts.length > 0,
    sessions: workouts.length,
    items,
  };
}

/** 计算单个运动的个人最好成绩 */
export function computeSportPersonalBest(
  sport: SportId,
  workouts: readonly Workout[],
  customSports: readonly CustomSport[] = [],
): SportPersonalBest {
  return buildSportPB(
    sport,
    workouts.filter((w) => w.sport === sport),
    customSports,
  );
}

/**
 * 计算多个运动的个人最好成绩（默认覆盖全部可选运动，无记录的运动返回「—」占位）
 */
export function computePersonalBests(
  workouts: readonly Workout[],
  customSports: readonly CustomSport[] = [],
  sportIds: readonly SportId[] = selectableSportIds(customSports),
): SportPersonalBest[] {
  const grouped = new Map<SportId, Workout[]>();
  for (const w of workouts) {
    const list = grouped.get(w.sport);
    if (list) list.push(w);
    else grouped.set(w.sport, [w]);
  }
  return sportIds.map((id) => buildSportPB(id, grouped.get(id) ?? [], customSports));
}
