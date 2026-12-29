export type SportId = 'run' | 'swim' | 'ski' | 'pullup' | 'cycle' | 'hike';

export type MoodId = 'easy' | 'good' | 'push' | 'burn';

export type SwimStroke = '自由泳' | '蛙泳' | '仰泳' | '蝶泳' | '混合';

export const SWIM_STROKES: SwimStroke[] = ['自由泳', '蛙泳', '仰泳', '蝶泳', '混合'];

export interface Workout {
  id: string;
  sport: SportId;
  /** 本地日期 YYYY-MM-DD */
  date: string;
  /** 训练时长（分钟），引体向上可不填（记 0） */
  durationMin: number;
  /** 距离（公里）。游泳在表单中以米录入，存储时换算为公里 */
  distanceKm?: number;
  /** 引体向上：组数 */
  sets?: number;
  /** 引体向上：总个数 */
  reps?: number;
  /** 游泳：泳姿 */
  stroke?: SwimStroke;
  /** 滑雪：单次最高速度 km/h */
  maxSpeed?: number;
  /** 滑雪：垂直落差 m */
  drop?: number;
  /** 滑雪：雪场 */
  resort?: string;
  /** 骑行 / 徒步：累计爬升 m */
  elevation?: number;
  mood: MoodId;
  note?: string;
  createdAt: number;
  /** 最近修改时间（云同步合并用，旧数据缺省时回退 createdAt） */
  updatedAt?: number;
}

export interface Profile {
  nickname: string;
  /** 每周训练目标（次） */
  weeklyGoal: number;
  /** 常练项目，用于首页快捷入口排序 */
  focusSports: SportId[];
  joinedAt: number;
  onboarded: boolean;
  /** 当前数据是否为示例数据 */
  isDemo: boolean;
}

export interface AppState {
  version: number;
  profile: Profile;
  workouts: Workout[];
  /** 资料最近修改时间（云同步合并用） */
  profileUpdatedAt: number;
  /** 已删除记录的墓碑（id -> 删除时间），用于云同步避免已删记录复活 */
  deletions: Record<string, number>;
}
