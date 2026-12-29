import type { AppState, MoodId, SportId, SwimStroke, Workout } from '../types';
import { addDays, fromKey, todayKey } from '../lib/date';

type Draft = Omit<Workout, 'id' | 'date' | 'createdAt'> & { offset: number };

function buildDemoWorkouts(today: string): Workout[] {
  const drafts: Draft[] = [];
  const push = (offset: number, sport: SportId, data: Partial<Draft> & { durationMin: number; mood: MoodId }) => {
    drafts.push({ offset, sport, ...data });
  };
  const run = (offset: number, km: number, min: number, mood: MoodId, note?: string) =>
    push(offset, 'run', { distanceKm: km, durationMin: min, mood, note });
  const swim = (
    offset: number,
    meters: number,
    min: number,
    stroke: SwimStroke,
    mood: MoodId,
    note?: string,
  ) =>
    push(offset, 'swim', {
      distanceKm: meters / 1000,
      durationMin: min,
      stroke,
      mood,
      note,
    });
  const ski = (
    offset: number,
    km: number,
    min: number,
    maxSpeed: number,
    drop: number,
    resort: string,
    mood: MoodId,
    note?: string,
  ) =>
    push(offset, 'ski', {
      distanceKm: km,
      durationMin: min,
      maxSpeed,
      drop,
      resort,
      mood,
      note,
    });
  const pullup = (
    offset: number,
    reps: number,
    sets: number,
    min: number,
    mood: MoodId,
    note?: string,
  ) => push(offset, 'pullup', { reps, sets, durationMin: min, mood, note });
  const cycle = (
    offset: number,
    km: number,
    min: number,
    elevation: number,
    mood: MoodId,
    note?: string,
  ) => push(offset, 'cycle', { distanceKm: km, durationMin: min, elevation, mood, note });
  const hike = (
    offset: number,
    km: number,
    min: number,
    elevation: number,
    mood: MoodId,
    note?: string,
  ) => push(offset, 'hike', { distanceKm: km, durationMin: min, elevation, mood, note });

  // ── 本周（目标 4 次，已完成 3 次；含今日 2 次）────────────────
  run(0, 6.4, 34, 'good', '下班后的城市慢跑，状态不错');
  pullup(0, 16, 4, 12, 'push', '分组完成，最后一组有点吃力');
  run(1, 5.8, 31, 'easy', '恢复跑，保持轻松节奏');

  // ── 上周（连续打卡 6 天：offset 0~5）──────────────────────────
  run(7, 5.2, 29, 'good', '公园环线，微风很舒服');
  run(5, 8.1, 43, 'push', '节奏跑，后 3 公里逐渐提速');
  pullup(4, 15, 3, 11, 'good');
  ski(3, 21.4, 250, 48.2, 840, '太舞滑雪小镇', 'push', '雪况很棒，中高级道刷了十几趟');
  swim(2, 1200, 32, '自由泳', 'good', '自由泳打腿练习 + 1200 米连续游');

  // ── 两周前 ────────────────────────────────────────────────
  cycle(9, 28.6, 78, 210, 'good', '周末郊线骑行，逆风路段有点磨人');
  hike(10, 12.6, 195, 860, 'good', '秋末的山脊线，落叶厚厚一层');
  run(12, 7.3, 39, 'good');
  swim(13, 1500, 38, '自由泳', 'push', '第一次连续游完 1500 米');
  pullup(15, 18, 4, 14, 'good', '尝试每组 5 个，完成度不错');

  // ── 三周前 ────────────────────────────────────────────────
  run(16, 10.2, 54, 'push', '第一次突破 10 公里！配速 5\'18"，解锁新里程碑');
  ski(17, 28.6, 300, 58.6, 1380, '万龙滑雪场', 'push', '全天畅滑，最高速度冲到 58.6 km/h');
  pullup(21, 16, 4, 12, 'good');
  swim(22, 1000, 26, '混合', 'easy', '蛙泳放松游，专注呼吸节奏');

  // ── 四周前（连续 9 天，offset 21~29）───────────────────────
  run(23, 12.6, 68, 'good', '长距离慢跑，为半马打底');
  cycle(24, 52.4, 132, 380, 'push', '环湖 52 公里，刷新单次骑行距离');
  pullup(25, 18, 3, 12, 'good', '每组 6 个，动作更稳了');
  run(26, 6.8, 36, 'good');
  run(27, 6.6, 35, 'easy');
  pullup(28, 16, 4, 12, 'easy');
  swim(29, 600, 18, '蛙泳', 'easy');

  // ── 五周前 ────────────────────────────────────────────────
  ski(31, 15.2, 185, 52.4, 720, '云顶滑雪公园', 'good', '新雪场打卡，公园道很有意思');
  pullup(32, 15, 3, 11, 'good');
  run(33, 9.4, 51, 'good', '渐进配速，最后 2 公里冲刺');
  swim(34, 800, 22, '仰泳', 'easy', '仰泳练习，换换泳姿');
  run(36, 5.6, 30, 'easy');

  // ── 六周前 ────────────────────────────────────────────────
  hike(37, 14.8, 230, 920, 'good', '和朋友的周末徒步，山顶视野绝佳');
  cycle(38, 34.8, 92, 260, 'good');
  run(40, 8.6, 46, 'good', '傍晚操场刷圈');
  swim(41, 1500, 37, '自由泳', 'push', '1500 米自由泳，比上次快了 1 分钟');
  pullup(42, 14, 3, 10, 'good');

  // ── 七周前 ────────────────────────────────────────────────
  run(44, 17.5, 96, 'push', '最长距离刷新！17.5 公里，半马越来越近了');
  ski(45, 11.6, 150, 41.8, 960, '万龙滑雪场', 'good', '雪季初开板，找回脚感');
  run(47, 6.2, 33, 'easy');
  swim(48, 2000, 46, '自由泳', 'push', '第一次游完 2000 米，解锁两千米长泳');
  pullup(49, 16, 4, 13, 'good');

  // ── 八周前 ────────────────────────────────────────────────
  cycle(51, 18.2, 52, 120, 'easy', '通勤顺路拉了一圈');
  run(52, 10.4, 56, 'good');
  pullup(53, 15, 3, 11, 'good');
  swim(55, 800, 21, '蛙泳', 'easy');
  run(56, 7.8, 41, 'good');

  // ── 九周前 ────────────────────────────────────────────────
  hike(58, 8.2, 130, 480, 'good', '轻松徒步，山里的空气很清醒');
  pullup(60, 14, 3, 10, 'good');
  run(61, 8.2, 44, 'good');
  pullup(62, 16, 4, 12, 'push');
  run(64, 5.8, 31, 'easy');

  // ── 十周前 ────────────────────────────────────────────────
  run(65, 12.4, 66, 'good', '周末长距离，配速稳定');
  pullup(66, 16, 4, 12, 'good');
  run(68, 9.0, 48, 'good');
  pullup(69, 12, 3, 9, 'easy');
  run(71, 6.4, 34, 'easy');

  // ── 十一周前 ──────────────────────────────────────────────
  run(72, 10.0, 54, 'good', '十公里节奏跑，找到巡航状态');
  pullup(73, 14, 3, 10, 'good');
  run(74, 6.0, 32, 'easy');
  pullup(76, 16, 3, 12, 'good');
  run(77, 8.4, 45, 'good');

  // ── 十二周前 ──────────────────────────────────────────────
  run(79, 11.6, 62, 'good', '沿着河堤跑了 11 公里，舒服');
  pullup(80, 15, 3, 11, 'good');
  run(82, 6.6, 35, 'easy');
  pullup(83, 13, 3, 9, 'easy');
  run(84, 7.4, 40, 'good');

  // ── 起点（约三个月前）────────────────────────────────────
  run(86, 4.2, 24, 'easy', '刚开始恢复训练，先找找感觉');
  pullup(87, 10, 3, 8, 'good', '第一次完整做完 10 个引体');
  run(88, 5.0, 28, 'good', '迈出第一步，先跑个 5 公里');

  const now = Date.now();
  const sortedDrafts = drafts
    .map((d, i) => ({ d, i }))
    .sort((a, b) => b.d.offset - a.d.offset || a.i - b.i);

  return sortedDrafts.map(({ d }, seq) => {
    const { offset, ...rest } = d;
    const date = addDays(today, -offset);
    const createdAt =
      offset === 0
        ? now - (rest.sport === 'run' ? 30 * 60000 : 2 * 3600000) - seq
        : fromKey(date).getTime() + seq * 1000;
    return {
      ...rest,
      id: `demo-${offset}-${rest.sport}-${seq}`,
      date,
      createdAt,
    };
  });
}

export function createDemoState(today = todayKey()): AppState {
  return {
    version: 1,
    profile: {
      nickname: 'Alex',
      weeklyGoal: 4,
      focusSports: ['run', 'swim', 'ski', 'pullup'],
      joinedAt: fromKey(addDays(today, -90)).getTime(),
      onboarded: true,
      isDemo: true,
    },
    workouts: buildDemoWorkouts(today),
    profileUpdatedAt: Date.now(),
    deletions: {},
  };
}
