/** 已下线的内置运动类型，仅用于兼容历史记录与旧云端数据 */
export type LegacySportId = 'run' | 'cycle';

/** 打卡表单里可选的预设运动类型 */
export type PresetSportId = 'swim' | 'ski' | 'pullup' | 'hike';

export type BuiltinSportId = LegacySportId | PresetSportId;

/** 内置或自定义运动类型 ID（自定义以 custom- 开头） */
export type SportId = BuiltinSportId | (string & {});

/** 运动记录方式：距离 / 次数 / 时长 */
export type SportMetric = 'distance' | 'reps' | 'duration';

export type SportIconKey =
  | 'run'
  | 'swim'
  | 'ski'
  | 'pullup'
  | 'cycle'
  | 'hike'
  | 'dumbbell'
  | 'heart-pulse'
  | 'flame'
  | 'activity'
  | 'timer'
  | 'yoga';

export interface CustomSport {
  id: string;
  name: string;
  icon: SportIconKey;
  color: string;
  metric: SportMetric;
  createdAt: number;
}

export type MoodId = 'easy' | 'good' | 'push' | 'burn';

export type SwimStroke = '自由泳' | '蛙泳' | '仰泳' | '蝶泳' | '混合';

export const SWIM_STROKES: SwimStroke[] = ['自由泳', '蛙泳', '仰泳', '蝶泳', '混合'];

/** 引体向上的动作类型：普通引体向上 / 双力臂 */
export type PullupType = 'pullup' | 'muscleup';

export interface Workout {
  id: string;
  sport: SportId;
  /** 本地日期 YYYY-MM-DD */
  date: string;
  /** 训练时长（分钟），按次数记录的项目可不填（记 0） */
  durationMin: number;
  /** 距离（公里）。游泳在表单中以米录入，存储时换算为公里 */
  distanceKm?: number;
  /** 组数（按次数记录的项目） */
  sets?: number;
  /** 总次数（引体向上为当日总量/各组之和） */
  reps?: number;
  /** 引体向上：每组完成的次数（按组输入，reps 为各组之和） */
  repSets?: number[];
  /** 游泳：泳姿 */
  stroke?: SwimStroke;
  /** 引体向上：动作类型（缺省为普通引体向上） */
  pullupType?: PullupType;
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
  /** 运动标签的自定义排列顺序（空数组表示默认顺序） */
  sportOrder: SportId[];
  /** 用户自定义运动类型 */
  customSports: CustomSport[];
  joinedAt: number;
  onboarded: boolean;
  /** 当前数据是否为示例数据 */
  isDemo: boolean;
}

/** GitHub 账号信息（用户 ID 与头像），随云端同步 */
export interface AccountInfo {
  provider: 'github';
  /** GitHub 数字用户 ID */
  id: number | null;
  /** GitHub 用户名（login） */
  login: string;
  name?: string;
  avatarUrl?: string;
  /** 最近一次从 GitHub 刷新的时间（云同步合并用） */
  updatedAt: number;
}

export interface AppState {
  version: number;
  profile: Profile;
  workouts: Workout[];
  /** 资料最近修改时间（云同步合并用） */
  profileUpdatedAt: number;
  /** 已删除记录的墓碑（id -> 删除时间），用于云同步避免已删记录复活 */
  deletions: Record<string, number>;
  /** GitHub 账号信息（ID、头像等），随云端同步 */
  account: AccountInfo | null;
}
