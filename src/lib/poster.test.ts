import { describe, expect, test } from 'vitest';
import { countUnlocked, evaluateBadges, getLevelInfo } from '../data/badges';
import { createDemoState } from '../data/demo';
import { SPORT_IDS, formatSportTotal } from '../data/sports';
import { diffDays, formatHours, fromKey, toKey, todayKey } from './date';
import { formatInt } from './format';
import {
  POSTER_HEATMAP_WEEKS,
  POSTER_HEIGHT,
  POSTER_WIDTH,
  buildPosterModel,
  drawPoster,
  posterToBlob,
} from './poster';
import { computeStats } from './stats';
import type { Workout } from '../types';

const TODAY = '2026-12-29';

function workout(partial: Partial<Workout> & Pick<Workout, 'date' | 'sport'>): Workout {
  return {
    id: Math.random().toString(36).slice(2),
    durationMin: 30,
    mood: 'good',
    createdAt: 0,
    ...partial,
  };
}

function modelFor(workouts: Workout[], nickname: string, joinedAt: number, isDemo = false) {
  const stats = computeStats(workouts, TODAY);
  const badges = evaluateBadges(stats);
  const model = buildPosterModel({
    nickname,
    joinedAt,
    isDemo,
    stats,
    badges,
    workouts,
    today: TODAY,
  });
  return { stats, badges, model };
}

describe('buildPosterModel', () => {
  test('海报规格常量', () => {
    expect(POSTER_WIDTH).toBe(1080);
    expect(POSTER_HEIGHT).toBe(1440);
    expect(POSTER_HEATMAP_WEEKS).toBe(26);
  });

  test('示例数据生成完整海报模型', () => {
    const demo = createDemoState(TODAY);
    const { stats, badges, model } = modelFor(
      demo.workouts,
      demo.profile.nickname,
      demo.profile.joinedAt,
      demo.profile.isDemo,
    );
    const unlocked = countUnlocked(badges);
    const level = getLevelInfo(unlocked);

    expect(model.nickname).toBe('Alex');
    expect(model.isDemo).toBe(true);
    expect(model.today).toBe(TODAY);
    expect(model.filename).toBe('milemark-poster-2026-12-29.png');

    // 加入天数：示例数据设定为 90 天前加入
    expect(model.joinedDays).toBe(diffDays(TODAY, toKey(new Date(demo.profile.joinedAt))) + 1);
    expect(model.joinedDays).toBe(91);

    expect(model.unlockedBadges).toBe(unlocked);
    expect(model.totalBadges).toBe(badges.length);
    expect(model.level).toEqual({ level: level.current.level, name: level.current.name });

    // 四项核心数据
    expect(model.stats.map((s) => s.label)).toEqual(['打卡次数', '累计时长', '消耗热量', '活跃天数']);
    expect(model.stats.map((s) => s.unit)).toEqual(['次', '小时', '千卡', '天']);
    expect(model.stats[0].value).toBe(formatInt(stats.totalSessions));
    expect(model.stats[1].value).toBe(formatHours(stats.totalDurationMin));
    expect(model.stats[2].value).toBe(formatInt(stats.totalCalories));
    expect(model.stats[3].value).toBe(formatInt(stats.activeDays));
    expect(model.stats[0].accent).toBe(true);
    expect(model.stats.slice(1).every((s) => !s.accent)).toBe(true);
    expect(model.sportTotal).toBe(67);

    // 项目分布：固定 6 行、占比合计为 1、有记录项目展示累计成绩
    expect(model.sportRows.map((r) => r.id)).toEqual(SPORT_IDS);
    const shareSum = model.sportRows.reduce((n, r) => n + r.share, 0);
    expect(shareSum).toBeCloseTo(1, 6);
    for (const row of model.sportRows) {
      const stat = stats.bySport[row.id];
      expect(row.sessions).toBe(stat.sessions);
      expect(row.total).toBe(stat.sessions > 0 ? formatSportTotal(row.id, stat) : '—');
      expect(row.share).toBeCloseTo(stat.sessions / stats.totalSessions, 6);
    }

    // 热力图与连续天数
    expect(model.heatmapWeeks).toBe(26);
    expect(model.heatmap.columns).toHaveLength(26);
    expect(model.heatmapActiveDays).toBe(model.heatmap.activeDays);
    expect(model.longestStreak).toBe(stats.longestStreak);
    expect(model.currentStreak).toBe(stats.currentStreak);
  });

  test('空数据：零值、占位与默认昵称', () => {
    const { badges, model } = modelFor([], '   ', fromKey(TODAY).getTime());

    expect(model.nickname).toBe('运动者');
    expect(model.isDemo).toBe(false);
    expect(model.joinedDays).toBe(1);
    expect(model.stats.map((s) => s.value)).toEqual(['0', '0', '0', '0']);
    expect(model.sportTotal).toBe(0);
    expect(model.sportRows.every((r) => r.sessions === 0 && r.total === '—' && r.share === 0)).toBe(
      true,
    );
    expect(model.currentStreak).toBe(0);
    expect(model.longestStreak).toBe(0);
    expect(model.heatmapActiveDays).toBe(0);
    expect(model.unlockedBadges).toBe(0);
    expect(model.totalBadges).toBe(badges.length);
    expect(model.level).toEqual({ level: 1, name: '初行者' });
  });

  test('自定义记录：时长格式、项目累计与占比、连续天数', () => {
    const workouts: Workout[] = [
      workout({ date: '2026-12-28', sport: 'run', durationMin: 300, distanceKm: 5 }),
      workout({ date: '2026-12-29', sport: 'pullup', durationMin: 0, reps: 40 }),
    ];
    const { stats, badges, model } = modelFor(
      workouts,
      '小林',
      fromKey('2026-12-01').getTime(),
    );

    expect(model.joinedDays).toBe(29);
    expect(model.stats[0].value).toBe('2');
    expect(model.stats[1].value).toBe('5.0');
    expect(model.stats[3].value).toBe('2');
    expect(model.currentStreak).toBe(2);
    expect(model.longestStreak).toBe(2);
    expect(model.heatmapActiveDays).toBe(2);
    expect(model.unlockedBadges).toBe(countUnlocked(badges));

    const run = model.sportRows.find((r) => r.id === 'run');
    const pullup = model.sportRows.find((r) => r.id === 'pullup');
    const swim = model.sportRows.find((r) => r.id === 'swim');
    expect(run).toMatchObject({ sessions: 1, total: '5.0 km', share: 0.5 });
    expect(pullup).toMatchObject({ sessions: 1, total: '40 个', share: 0.5 });
    expect(swim).toMatchObject({ sessions: 0, total: '—', share: 0 });
    expect(stats.bySport.pullup.totalReps).toBe(40);
  });

  test('未传 today 时使用今天日期命名文件', () => {
    const stats = computeStats([], TODAY);
    const model = buildPosterModel({
      nickname: 'M',
      joinedAt: Date.now(),
      stats,
      badges: evaluateBadges(stats),
      workouts: [],
    });
    expect(model.today).toBe(todayKey());
    expect(model.filename).toBe(`milemark-poster-${todayKey()}.png`);
  });
});

describe('drawPoster', () => {
  function createMockCanvas() {
    const texts: { text: string; x: number; y: number }[] = [];
    const gradient = { addColorStop: () => {} };
    const ctx: Record<string, unknown> = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      measureText: (text: string) => {
        const m = /(\d+)px/.exec(String(ctx.font));
        const size = m ? Number(m[1]) : 16;
        return { width: Array.from(String(text)).length * size * 0.6 };
      },
      fillText: (text: string, x: number, y: number) => {
        texts.push({ text: String(text), x, y });
      },
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
    };
    const noops = [
      'fillRect',
      'beginPath',
      'moveTo',
      'lineTo',
      'arcTo',
      'arc',
      'closePath',
      'fill',
      'stroke',
      'save',
      'restore',
      'translate',
      'scale',
    ];
    for (const name of noops) ctx[name] = () => {};
    const canvas = {
      width: 0,
      height: 0,
      getContext: (kind: string) => (kind === '2d' ? ctx : null),
    };
    return { canvas: canvas as unknown as HTMLCanvasElement, texts };
  }

  test('在 1080×1440 画布上绘制完整海报文案', async () => {
    const demo = createDemoState(TODAY);
    const { model } = modelFor(
      demo.workouts,
      demo.profile.nickname,
      demo.profile.joinedAt,
      demo.profile.isDemo,
    );
    const { canvas, texts } = createMockCanvas();
    await drawPoster(canvas, model);

    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(1440);
    expect(texts.every((t) => Number.isFinite(t.x) && Number.isFinite(t.y))).toBe(true);

    const all = texts.map((t) => t.text);
    expect(all).toContain('Alex');
    expect(all).toContain(`Lv.${model.level.level} ${model.level.name}`);
    expect(all).toContain('项目分布');
    expect(all).toContain(`近 26 周训练热力图`);
    expect(all).toContain('每一步，都算数');
    expect(all).toContain('当前连续 6 天');
    for (const label of ['打卡次数', '累计时长', '消耗热量', '活跃天数']) {
      expect(all).toContain(label);
    }
    for (const row of model.sportRows) {
      expect(all).toContain(row.name);
    }
  });

  test('空数据海报使用占位脚标', async () => {
    const { model } = modelFor([], '运动者', fromKey(TODAY).getTime());
    const { canvas, texts } = createMockCanvas();
    await drawPoster(canvas, model);
    const all = texts.map((t) => t.text);
    expect(all).toContain('今天就开始');
    expect(all).toContain('0');
  });
});

describe('posterToBlob', () => {
  test('解析 PNG Blob 并透传绘制失败', async () => {
    const ok = {
      toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob(['x'], { type: 'image/png' })),
    } as unknown as HTMLCanvasElement;
    const blob = await posterToBlob(ok);
    expect(blob.type).toBe('image/png');

    const empty = { toBlob: (cb: (blob: Blob | null) => void) => cb(null) } as unknown as HTMLCanvasElement;
    await expect(posterToBlob(empty)).rejects.toThrow('海报生成失败');

    const broken = {
      toBlob: () => {
        throw new Error('tainted canvas');
      },
    } as unknown as HTMLCanvasElement;
    await expect(posterToBlob(broken)).rejects.toThrow('tainted canvas');
  });
});
