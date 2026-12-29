const pad2 = (n: number) => String(n).padStart(2, '0');

export const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'];
const WEEKDAY_FULL = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/** 将 Date 转成本地日期 key：YYYY-MM-DD */
export function toKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayKey(): string {
  return toKey(new Date());
}

/** 解析日期 key，固定取本地中午，规避夏令时与跨时区偏移 */
export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDays(key: string, delta: number): string {
  const d = fromKey(key);
  d.setDate(d.getDate() + delta);
  return toKey(d);
}

/** a - b 的天数差 */
export function diffDays(a: string, b: string): number {
  return Math.round((fromKey(a).getTime() - fromKey(b).getTime()) / 86400000);
}

export function isValidKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  return toKey(fromKey(key)) === key;
}

/** 周一 = 0 … 周日 = 6 */
export function weekdayMon0(key: string): number {
  return (fromKey(key).getDay() + 6) % 7;
}

export function weekdayShort(key: string): string {
  return WEEKDAY_FULL[fromKey(key).getDay()];
}

export function startOfWeek(key: string): string {
  return addDays(key, -weekdayMon0(key));
}

export function endOfWeek(key: string): string {
  return addDays(startOfWeek(key), 6);
}

/** 月初：YYYY-MM-01 */
export function startOfMonth(key: string): string {
  return `${key.slice(0, 7)}-01`;
}

export function monthKey(key: string): string {
  return key.slice(0, 7);
}

/** 按月偏移，返回当月 1 号，支持跨年 */
export function addMonths(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1, 12);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`;
}

export function formatMonthDay(key: string): string {
  const d = fromKey(key);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function formatFullDate(key: string): string {
  const d = fromKey(key);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

export function formatMonthTitle(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${y}年${m}月`;
}

export function formatRelativeDay(key: string, today = todayKey()): string {
  const diff = diffDays(today, key);
  if (diff === 0) return '今天';
  if (diff === 1) return '昨天';
  if (diff === 2) return '前天';
  if (diff === -1) return '明天';
  if (diff > 2 && diff < 7) return `${diff} 天前`;
  return formatMonthDay(key);
}

/** 例：12月29日 · 周二（今天会追加标记） */
export function formatDateWithWeek(key: string, today = todayKey()): string {
  const suffix = key === today ? ' · 今天' : key === addDays(today, -1) ? ' · 昨天' : '';
  return `${formatMonthDay(key)} ${weekdayShort(key)}${suffix}`;
}

export function formatWeekRange(weekStart: string): string {
  const weekEnd = addDays(weekStart, 6);
  const a = fromKey(weekStart);
  const b = fromKey(weekEnd);
  if (a.getMonth() === b.getMonth()) {
    return `${a.getMonth() + 1}月${a.getDate()}日 - ${b.getDate()}日`;
  }
  return `${a.getMonth() + 1}月${a.getDate()}日 - ${b.getMonth() + 1}月${b.getDate()}日`;
}

export function getGreeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 13) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

/** 时长的可读形式：45 分钟 / 1 小时 15 分 */
export function formatDuration(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${h} 小时` : `${h} 小时 ${rest} 分`;
}

/** 紧凑时长：45min / 1h15m */
export function formatDurationCompact(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${h} h` : `${h} h ${rest} min`;
}

/** 小时数（保留一位小数） */
export function formatHours(min: number): string {
  return (min / 60).toFixed(min >= 600 ? 0 : 1);
}
