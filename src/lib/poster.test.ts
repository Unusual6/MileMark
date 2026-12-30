import { describe, expect, test } from 'vitest';
import { countUnlocked, evaluateBadges, getLevelInfo } from '../data/badges';
import { createDemoState } from '../data/demo';
import { PRESET_SPORT_IDS, formatSportTotal } from '../data/sports';
import { addDays, diffDays, formatHours, fromKey, toKey, todayKey } from './date';
import { formatInt } from './format';
import { computePersonalBests } from './pb';
import {
  POSTER_HEATMAP_WEEKS,
  POSTER_HEIGHT,
  POSTER_WIDTH,
  buildPosterModel,
  drawPoster,
  posterToBlob,
} from './poster';
import { computeStats } from './stats';
import type { CustomSport, Workout } from '../types';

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

function modelFor(
  workouts: Workout[],
  nickname: string,
  joinedAt: number,
  isDemo = false,
  customSports: readonly CustomSport[] = [],
) {
  const stats = computeStats(workouts, TODAY, customSports);
  const badges = evaluateBadges(stats);
  const model = buildPosterModel({
    nickname,
    joinedAt,
    isDemo,
    stats,
    badges,
    workouts,
    customSports,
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
      demo.profile.customSports,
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

    expect(model.unlockedBadges).toBe(17);
    expect(model.unlockedBadges).toBe(unlocked);
    expect(model.totalBadges).toBe(27);
    expect(model.totalBadges).toBe(badges.length);
    expect(model.level).toEqual({ level: 4, name: '突破者' });
    expect(model.level).toEqual({ level: level.current.level, name: level.current.name });

    // 两项核心数据：去掉消耗热量与活跃天数（活跃天数已在热力图卡头展示）
    expect(model.stats.map((s) => s.label)).toEqual(['打卡次数', '累计时长']);
    expect(model.stats.map((s) => s.unit)).toEqual(['次', '小时']);
    expect(model.stats[0].value).toBe(formatInt(stats.totalSessions));
    expect(model.stats[1].value).toBe(formatHours(stats.totalDurationMin));
    expect(model.stats[0].accent).toBe(true);
    expect(model.stats[1].accent).toBeFalsy();
    expect(model.sportTotal).toBe(67);

    // 运动 PB：有记录的项目按打卡次数降序（最多 6 项），主 PB + 其余分项摘要
    expect(model.pbs.map((p) => p.sport)).toEqual([
      'pullup',
      'swim',
      'custom-core01',
      'hike',
      'ski',
    ]);
    const demoPBs = computePersonalBests(
      demo.workouts,
      demo.profile.customSports,
      model.pbs.map((p) => p.sport),
    );
    model.pbs.forEach((pb, i) => {
      const [primary, ...rest] = demoPBs[i].items;
      expect(pb.label).toBe(primary.label);
      expect(pb.value).toBe(primary.value);
      expect(pb.date).toBe(primary.date);
      expect(pb.sub).toBe(
        rest
          .filter((item) => item.value !== '—')
          .map((item) => `${item.label} ${item.value}`)
          .join(' · '),
      );
    });
    expect(model.pbs[0]).toMatchObject({
      name: '引体向上',
      label: '当天总容量',
      value: '18 个',
      date: addDays(TODAY, -15),
    });
    expect(model.pbs[1]).toMatchObject({ name: '游泳', label: '最远距离', value: '2,000 米' });
    expect(model.pbs[2]).toMatchObject({
      name: '核心训练',
      label: '单次最多',
      value: '22 次',
      date: addDays(TODAY, -16),
    });
    expect(model.pbs[4]).toMatchObject({ name: '滑雪', label: '最高速度', value: '58.6 km/h' });

    // 项目分布：预设 + 自定义共 5 行、占比合计为 1、有记录项目展示累计成绩
    expect(model.sportRows.map((r) => r.id)).toEqual([
      'swim',
      'ski',
      'pullup',
      'hike',
      'custom-core01',
    ]);
    const shareSum = model.sportRows.reduce((n, r) => n + r.share, 0);
    expect(shareSum).toBeCloseTo(1, 6);
    for (const row of model.sportRows) {
      const stat = stats.bySport[row.id];
      expect(row.sessions).toBe(stat.sessions);
      expect(row.total).toBe(
        stat.sessions > 0 ? formatSportTotal(row.id, stat, demo.profile.customSports) : '—',
      );
      expect(row.share).toBeCloseTo(stat.sessions / stats.totalSessions, 6);
    }
    expect(model.sportRows.find((r) => r.id === 'custom-core01')).toMatchObject({
      name: '核心训练',
      sessions: 15,
      total: '240 次',
      share: 15 / 67,
    });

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
    expect(model.stats.map((s) => s.value)).toEqual(['0', '0']);
    expect(model.pbs).toEqual([]);
    expect(model.sportTotal).toBe(0);
    // 空数据展示预设的 4 个项目
    expect(model.sportRows.map((r) => r.id)).toEqual(PRESET_SPORT_IDS);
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
    expect(model.currentStreak).toBe(2);
    expect(model.longestStreak).toBe(2);
    expect(model.heatmapActiveDays).toBe(2);
    expect(model.unlockedBadges).toBe(countUnlocked(badges));

    const run = model.sportRows.find((r) => r.id === 'run');
    const pullup = model.sportRows.find((r) => r.id === 'pullup');
    const swim = model.sportRows.find((r) => r.id === 'swim');
    // 有记录的旧类型排在预设之后，不足 6 行时用预设补齐
    expect(model.sportRows.map((r) => r.id)).toEqual(['swim', 'ski', 'pullup', 'hike', 'run']);
    expect(run).toMatchObject({ sessions: 1, total: '5.0 km', share: 0.5 });
    expect(pullup).toMatchObject({ sessions: 1, total: '40 个', share: 0.5 });
    expect(swim).toMatchObject({ sessions: 0, total: '—', share: 0 });
    expect(stats.bySport.pullup.totalReps).toBe(40);

    // 运动 PB：同次数按可见项目顺序（引体先于跑步），零时长记录仍产生当天总容量 PB
    expect(model.pbs.map((p) => p.sport)).toEqual(['pullup', 'run']);
    expect(model.pbs[0]).toMatchObject({
      name: '引体向上',
      label: '当天总容量',
      value: '40 个',
      date: '2026-12-29',
      sub: '单组最多 40 个',
    });
    expect(model.pbs[1]).toMatchObject({
      name: '跑步',
      label: '最远距离',
      value: '5 km',
      date: '2026-12-28',
    });
    expect(model.pbs[1].sub).toContain('最长时长 5 小时');
  });

  test('自定义运动：仅展示定义与记录对应的行', () => {
    const customSports: CustomSport[] = [
      {
        id: 'custom-yoga01',
        name: '瑜伽',
        icon: 'yoga',
        color: '#4ADE80',
        metric: 'duration',
        createdAt: 100,
      },
    ];
    const workouts: Workout[] = [
      workout({ date: '2026-12-29', sport: 'custom-yoga01', durationMin: 45 }),
    ];
    const { model } = modelFor(
      workouts,
      '小林',
      fromKey('2026-12-01').getTime(),
      false,
      customSports,
    );
    expect(model.sportRows.map((r) => r.id)).toEqual([
      'swim',
      'ski',
      'pullup',
      'hike',
      'custom-yoga01',
    ]);
    expect(model.sportRows.find((r) => r.id === 'custom-yoga01')).toMatchObject({
      name: '瑜伽',
      sessions: 1,
      total: '45 分钟',
      share: 1,
    });
    expect(model.pbs).toHaveLength(1);
    expect(model.pbs[0]).toMatchObject({
      sport: 'custom-yoga01',
      name: '瑜伽',
      label: '最长时长',
      value: '45 分钟',
      date: '2026-12-29',
      sub: '',
    });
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
      demo.profile.customSports,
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
    expect(all).toContain('17/27');
    for (const label of ['打卡次数', '累计时长', '运动 PB', '个人最好成绩']) {
      expect(all).toContain(label);
    }
    expect(all).not.toContain('消耗热量');
    expect(all).not.toContain('活跃天数');
    for (const row of model.sportRows) {
      expect(all).toContain(row.name);
    }
    expect(all).toContain('核心训练');
    for (const pb of model.pbs) {
      expect(all).toContain(pb.name);
      expect(all).toContain(`· ${pb.label}`);
      expect(all).toContain(pb.value);
    }
  });

  test('空数据海报使用占位脚标', async () => {
    const { model } = modelFor([], '运动者', fromKey(TODAY).getTime());
    const { canvas, texts } = createMockCanvas();
    await drawPoster(canvas, model);
    const all = texts.map((t) => t.text);
    expect(all).toContain('今天就开始');
    expect(all).toContain('0');
    expect(all).toContain('运动 PB');
    expect(all).toContain('完成第一次训练后，这里会展示你的运动 PB');
    expect(all).not.toContain('消耗热量');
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
