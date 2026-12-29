import { CORE_SPORTS } from './sports';
import type { AppState, CustomSport, MoodId, SportId, SwimStroke, Workout } from '../types';
import { addDays, fromKey, todayKey } from '../lib/date';

type Draft = Omit<Workout, 'id' | 'date' | 'createdAt'> & { offset: number };

const DEMO_CUSTOM_SPORT_ID = 'custom-core01';

function splitRepSets(reps: number, sets: number): number[] {
  const count = Math.max(1, sets);
  const base = Math.floor(reps / count);
  const rest = reps - base * count;
  return Array.from({ length: count }, (_, i) => Math.max(1, base + (i < rest ? 1 : 0)));
}

function buildDemoWorkouts(today: string): Workout[] {
  const drafts: Draft[] = [];
  const push = (
    offset: number,
    sport: SportId,
    data: Partial<Draft> & { durationMin: number; mood: MoodId },
  ) => {
    drafts.push({ offset, sport, ...data });
  };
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
    mood: MoodId = 'good',
    note?: string,
  ) =>
    push(offset, 'pullup', {
      reps,
      sets,
      repSets: splitRepSets(reps, sets),
      durationMin: min,
      mood,
      note,
    });
  const muscleup = (
    offset: number,
    reps: number,
    sets: number,
    min: number,
    mood: MoodId = 'push',
    note?: string,
  ) =>
    push(offset, 'pullup', {
      reps,
      sets,
      repSets: splitRepSets(reps, sets),
      durationMin: min,
      pullupType: 'muscleup',
      mood,
      note,
    });
  const hike = (
    offset: number,
    km: number,
    min: number,
    elevation: number,
    mood: MoodId = 'good',
    note?: string,
  ) => push(offset, 'hike', { distanceKm: km, durationMin: min, elevation, mood, note });
  const core = (
    offset: number,
    reps: number,
    sets: number,
    min: number,
    mood: MoodId = 'good',
    note?: string,
  ) => push(offset, DEMO_CUSTOM_SPORT_ID, { reps, sets, durationMin: min, mood, note });

  // ── 今日（3 次）与本周 ─────────────────────────────────────
  swim(0, 1200, 32, '自由泳', 'good', '自由泳打腿练习 + 1200 米连续游');
  pullup(0, 16, 4, 12, 'push', '分组完成，最后一组有点吃力');
  core(0, 12, 4, 10, 'good', '平板支撑、卷腹与俄罗斯转体组合');
  hike(1, 5.8, 78, 260, 'easy', '傍晚沿河慢走，放松一下腿');
  swim(2, 1000, 26, '混合', 'easy', '蛙泳放松游，专注呼吸节奏');
  ski(3, 21.4, 250, 48.2, 840, '太舞滑雪小镇', 'push', '雪况很棒，中高级道刷了十几趟');
  pullup(4, 15, 3, 11, 'good');
  hike(5, 8.1, 110, 430, 'push', '周末小环线，爬升有点意思');

  // ── 上周 ────────────────────────────────────────────────
  swim(7, 1500, 38, '自由泳', 'push', '第一次连续游完 1500 米');
  core(9, 20, 4, 15, 'good', '核心力量加强，动作更稳了');
  hike(10, 12.6, 195, 860, 'good', '秋末的山脊线，落叶厚厚一层');
  core(12, 18, 4, 14, 'good');
  swim(13, 1200, 32, '蛙泳', 'easy');
  pullup(15, 18, 4, 14, 'good', '尝试每组 5 个，完成度不错');
  core(16, 22, 4, 16, 'push', '首次完成 22 次核心组合');
  ski(17, 28.6, 300, 58.6, 1380, '万龙滑雪场', 'push', '全天畅滑，最高速度冲到 58.6 km/h');

  // ── 两周前 ──────────────────────────────────────────────
  pullup(21, 16, 4, 12, 'good');
  swim(22, 1000, 26, '混合', 'easy');
  hike(23, 12.6, 200, 900, 'good', '山顶风很大，视野却格外开阔');
  swim(24, 1500, 38, '自由泳', 'good');
  muscleup(25, 5, 3, 12, 'push', '第一次挑战双力臂，完成 5 个');
  core(26, 16, 4, 12, 'good');
  hike(27, 6.8, 95, 380, 'easy');
  pullup(28, 16, 4, 12, 'easy');
  swim(29, 600, 18, '蛙泳', 'easy');

  // ── 三周前 ──────────────────────────────────────────────
  ski(31, 15.2, 185, 52.4, 720, '云顶滑雪公园', 'good', '新雪场打卡，公园道很有意思');
  pullup(32, 15, 3, 11, 'good');
  core(33, 18, 4, 14, 'good');
  swim(34, 800, 22, '仰泳', 'easy', '仰泳练习，换换泳姿');
  hike(36, 5.6, 80, 240, 'easy');
  hike(37, 14.8, 230, 920, 'good', '和朋友的周末徒步，山顶视野绝佳');
  core(38, 14, 3, 11, 'good');
  swim(40, 1500, 37, '自由泳', 'push', '1500 米自由泳，比上次快了 1 分钟');
  pullup(41, 14, 3, 10, 'good');

  // ── 四周前 ──────────────────────────────────────────────
  hike(44, 17.5, 285, 1100, 'push', '最长距离刷新！17.5 公里，爬升超过 1000 米');
  ski(45, 11.6, 150, 41.8, 960, '万龙滑雪场', 'good', '雪季初开板，找回脚感');
  swim(47, 800, 21, '蛙泳', 'easy');
  swim(48, 2000, 46, '自由泳', 'push', '第一次游完 2000 米，解锁两千米长泳');
  pullup(49, 16, 4, 13, 'good');
  core(51, 15, 3, 11, 'easy');
  hike(52, 10.4, 160, 700, 'good');
  pullup(53, 15, 3, 11, 'good');
  swim(55, 800, 21, '蛙泳', 'easy');
  core(56, 20, 4, 15, 'push');
  hike(58, 8.2, 130, 480, 'good', '轻松徒步，山里的空气很清醒');
  pullup(60, 14, 3, 10, 'good');
  core(61, 14, 3, 10, 'good');
  pullup(62, 16, 4, 12, 'push');
  swim(64, 1000, 25, '自由泳', 'easy');
  hike(65, 12.4, 190, 820, 'good', '周末长距离，配速稳定');
  pullup(66, 16, 4, 12, 'good');
  core(68, 16, 4, 12, 'good');
  pullup(69, 12, 3, 9, 'easy');
  swim(71, 600, 17, '蛙泳', 'easy');
  core(72, 18, 3, 12, 'good');
  pullup(73, 14, 3, 10, 'good');
  swim(74, 800, 21, '混合', 'easy');
  pullup(76, 16, 3, 12, 'good');
  core(77, 15, 3, 11, 'good');
  hike(79, 11.6, 180, 760, 'good', '沿着河堤走了 11 公里，舒服');
  pullup(80, 15, 3, 11, 'good');
  swim(82, 600, 17, '仰泳', 'easy');
  pullup(83, 13, 3, 9, 'easy');
  core(84, 12, 3, 9, 'good');

  // ── 起点（约三个月前）────────────────────────────────────
  swim(86, 400, 14, '蛙泳', 'easy', '刚开始恢复训练，先从 400 米找找水感');
  pullup(87, 10, 3, 8, 'good', '第一次完整做完 10 个引体');
  core(88, 10, 3, 8, 'good', '迈出第一步，核心训练入门');

  const sortedDrafts = drafts
    .map((d, i) => ({ d, i }))
    .sort((a, b) => b.d.offset - a.d.offset || a.i - b.i);

  return sortedDrafts.map(({ d }, seq) => {
    const { offset, ...rest } = d;
    const date = addDays(today, -offset);
    const createdAt = fromKey(date).getTime() + seq * 1000;
    return {
      ...rest,
      id: `demo-${offset}-${rest.sport}-${seq}`,
      date,
      createdAt,
    };
  });
}

export function createDemoState(today = todayKey()): AppState {
  const joined = fromKey(addDays(today, -90)).getTime();
  const coreSport: CustomSport = {
    id: DEMO_CUSTOM_SPORT_ID,
    name: '核心训练',
    icon: 'dumbbell',
    color: '#A78BFA',
    metric: 'reps',
    createdAt: joined,
  };
  return {
    version: 1,
    profile: {
      nickname: 'Alex',
      weeklyGoal: 4,
      focusSports: [...CORE_SPORTS],
      sportOrder: [],
      customSports: [coreSport],
      joinedAt: joined,
      onboarded: true,
      isDemo: true,
    },
    workouts: buildDemoWorkouts(today),
    profileUpdatedAt: Date.now(),
    deletions: {},
    account: null,
  };
}
