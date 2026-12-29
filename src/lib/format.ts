/** 本地化整数：1,234 */
export function formatInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** 去掉多余小数零：12.50 → 12.5，12.00 → 12 */
export function trimNum(n: number, digits = 2): string {
  const fixed = n.toFixed(digits);
  return fixed.replace(/\.?0+$/, '') || '0';
}

/** 保留固定小数位（千分位） */
export function formatFixed(n: number, digits = 1): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** 配速：秒/单位 → 5'32" */
export function formatPace(secPerUnit: number): string {
  if (!Number.isFinite(secPerUnit) || secPerUnit <= 0) return "--";
  const total = Math.round(secPerUnit);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}'${String(s).padStart(2, '0')}"`;
}

/** 配速（分钟/公里） */
export function pacePerKm(distanceKm: number, durationMin: number): number {
  if (distanceKm <= 0 || durationMin <= 0) return 0;
  return (durationMin * 60) / distanceKm;
}

/** 配速（秒/100m），游泳用 */
export function pacePer100m(distanceKm: number, durationMin: number): number {
  const meters = distanceKm * 1000;
  if (meters <= 0 || durationMin <= 0) return 0;
  return (durationMin * 60 * 100) / meters;
}

/** 平均速度 km/h */
export function avgSpeedKmh(distanceKm: number, durationMin: number): number {
  if (distanceKm <= 0 || durationMin <= 0) return 0;
  return distanceKm / (durationMin / 60);
}

/** 清洗小数输入：仅保留数字与一个小数点，并限制小数位 */
export function cleanDecimalInput(raw: string, decimals = 2): string {
  let v = raw.replace(/[^\d.]/g, '');
  const dot = v.indexOf('.');
  if (dot !== -1) {
    v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, '');
    if (decimals === 0) v = v.slice(0, dot);
    else v = v.slice(0, dot + 1 + decimals);
  }
  v = v.replace(/^0+(?=\d)/, '');
  if (v.startsWith('.')) v = `0${v}`;
  return v;
}

/** 清洗整数输入 */
export function cleanIntInput(raw: string): string {
  const v = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return v.slice(0, 7);
}
