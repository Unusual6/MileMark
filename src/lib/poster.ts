import { countUnlocked, getLevelInfo, type BadgeStatus } from '../data/badges';
import { formatSportTotal, sportConfig, visibleSportIds } from '../data/sports';
import type { CustomSport, SportId, Workout } from '../types';
import { diffDays, formatHours, toKey, todayKey } from './date';
import { formatInt } from './format';
import { buildHeatmap, type HeatmapData, type OverallStats } from './stats';

// ── 海报规格 ──────────────────────────────────────────────

export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1440;
export const POSTER_HEATMAP_WEEKS = 26;

const PAD = 72;
const RIGHT = POSTER_WIDTH - PAD;
const CONTENT_W = RIGHT - PAD;
/** 卡片内部右边界（卡片左右内边距 30） */
const INNER_LEFT = PAD + 30;
const INNER_RIGHT = RIGHT - 30;

const SANS_FAMILY = 'Noto Sans SC Variable';
const NUM_FAMILY = 'Barlow Condensed';
const SANS = `"${SANS_FAMILY}", "PingFang SC", "Microsoft YaHei", sans-serif`;
const NUM = `"${NUM_FAMILY}", "${SANS_FAMILY}", "PingFang SC", sans-serif`;

const C = {
  bg: '#080b11',
  text: '#f4f7fc',
  text2: '#c3cde0',
  muted: '#8894ab',
  muted2: '#64708a',
  brand: '#d4ff4f',
  brandSoft: 'rgba(212, 255, 79, 0.14)',
  brandBorder: 'rgba(212, 255, 79, 0.38)',
  brandInk: '#e9ffb2',
  line: 'rgba(255, 255, 255, 0.09)',
  card: 'rgba(255, 255, 255, 0.045)',
  ringTrack: 'rgba(255, 255, 255, 0.06)',
};

const HEAT_FILLS = [
  'rgba(255, 255, 255, 0.055)',
  'rgba(212, 255, 79, 0.26)',
  'rgba(212, 255, 79, 0.48)',
  'rgba(212, 255, 79, 0.72)',
  '#d4ff4f',
];

// ── 数据模型 ──────────────────────────────────────────────

export interface PosterStat {
  label: string;
  value: string;
  unit: string;
  accent?: boolean;
}

export interface PosterSportRow {
  id: SportId;
  name: string;
  color: string;
  sessions: number;
  /** 累计成绩（如 235.5 km / 285 个），无记录时为 — */
  total: string;
  /** 打卡次数占比 0~1 */
  share: number;
}

export interface PosterModel {
  nickname: string;
  isDemo: boolean;
  /** YYYY-MM-DD */
  today: string;
  joinedDays: number;
  level: { level: number; name: string };
  unlockedBadges: number;
  totalBadges: number;
  stats: PosterStat[];
  sportTotal: number;
  sportRows: PosterSportRow[];
  heatmap: HeatmapData;
  heatmapWeeks: number;
  heatmapActiveDays: number;
  longestStreak: number;
  currentStreak: number;
  filename: string;
}

export interface PosterInput {
  nickname: string;
  joinedAt: number;
  isDemo?: boolean;
  stats: OverallStats;
  badges: BadgeStatus[];
  workouts: Workout[];
  customSports?: readonly CustomSport[];
  today?: string;
}

export function buildPosterModel(input: PosterInput): PosterModel {
  const { nickname, joinedAt, isDemo = false, stats, badges, workouts, customSports = [] } = input;
  const today = input.today ?? todayKey();
  const unlocked = countUnlocked(badges);
  const levelInfo = getLevelInfo(unlocked);
  const joinedDays = Math.max(1, diffDays(today, toKey(new Date(joinedAt))) + 1);
  const hoursText = stats.totalDurationMin > 0 ? formatHours(stats.totalDurationMin) : '0';

  const statCards: PosterStat[] = [
    { label: '打卡次数', value: formatInt(stats.totalSessions), unit: '次', accent: true },
    { label: '累计时长', value: hoursText, unit: '小时' },
    { label: '消耗热量', value: formatInt(stats.totalCalories), unit: '千卡' },
    { label: '活跃天数', value: formatInt(stats.activeDays), unit: '天' },
  ];

  // 海报最多展示 6 行：有记录的按次数降序优先，不足时用其余可见项目补齐
  const visible = visibleSportIds(customSports, workouts.map((w) => w.sport));
  const present = visible
    .filter((id) => (stats.bySport[id]?.sessions ?? 0) > 0)
    .sort((a, b) => (stats.bySport[b]?.sessions ?? 0) - (stats.bySport[a]?.sessions ?? 0));
  const picked = new Set<SportId>(present.slice(0, 6));
  if (picked.size < 6) {
    for (const id of visible) {
      if (picked.size >= 6) break;
      picked.add(id);
    }
  }
  const sportRows: PosterSportRow[] = visible
    .filter((id) => picked.has(id))
    .map((id) => {
      const cfg = sportConfig(id, customSports);
      const s = stats.bySport[id];
      const sessions = s?.sessions ?? 0;
      return {
        id,
        name: cfg.name,
        color: cfg.color,
        sessions,
        total: s && sessions > 0 ? formatSportTotal(id, s, customSports) : '—',
        share: stats.totalSessions > 0 ? sessions / stats.totalSessions : 0,
      };
    });

  const heatmap = buildHeatmap(workouts, POSTER_HEATMAP_WEEKS, today);

  return {
    nickname: nickname.trim() || '运动者',
    isDemo,
    today,
    joinedDays,
    level: { level: levelInfo.current.level, name: levelInfo.current.name },
    unlockedBadges: unlocked,
    totalBadges: badges.length,
    stats: statCards,
    sportTotal: stats.totalSessions,
    sportRows,
    heatmap,
    heatmapWeeks: POSTER_HEATMAP_WEEKS,
    heatmapActiveDays: heatmap.activeDays,
    longestStreak: stats.longestStreak,
    currentStreak: stats.currentStreak,
    filename: `milemark-poster-${today}.png`,
  };
}

// ── 绘制辅助 ──────────────────────────────────────────────

type Ctx = CanvasRenderingContext2D;

function roundRectPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function setFont(ctx: Ctx, weight: number, size: number, family: 'sans' | 'num' = 'sans'): void {
  ctx.font = `${weight} ${size}px ${family === 'num' ? NUM : SANS}`;
}

/** 带字距绘制，返回总宽度 */
function drawTrackingText(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  tracking: number,
): number {
  const chars = Array.from(text);
  let cursor = x;
  for (const ch of chars) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + tracking;
  }
  return chars.length > 0 ? cursor - tracking - x : 0;
}

interface RichPart {
  text: string;
  color: string;
  weight: number;
  size: number;
  family?: 'sans' | 'num';
}

function richWidth(ctx: Ctx, parts: RichPart[]): number {
  let width = 0;
  for (const part of parts) {
    setFont(ctx, part.weight, part.size, part.family);
    width += ctx.measureText(part.text).width;
  }
  return width;
}

function drawRich(
  ctx: Ctx,
  parts: RichPart[],
  x: number,
  y: number,
  align: 'left' | 'right' = 'left',
): void {
  const total = richWidth(ctx, parts);
  let cursor = align === 'right' ? x - total : x;
  ctx.textAlign = 'left';
  for (const part of parts) {
    setFont(ctx, part.weight, part.size, part.family);
    ctx.fillStyle = part.color;
    ctx.fillText(part.text, cursor, y);
    cursor += ctx.measureText(part.text).width;
  }
}

function fitText(ctx: Ctx, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1) {
    chars.pop();
    if (ctx.measureText(`${chars.join('')}…`).width <= maxWidth) break;
  }
  return `${chars.join('')}…`;
}

function drawCard(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = C.card;
  ctx.fill();
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** 按 LogoMark 的 SVG 比例在画布上复刻品牌标志 */
function drawLogo(ctx: Ctx, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 64, size / 64);

  roundRectPath(ctx, 0, 0, 64, 64, 17);
  const grad = ctx.createLinearGradient(0, 0, 64, 64);
  grad.addColorStop(0, '#1D2C42');
  grad.addColorStop(1, '#0A0E15');
  ctx.fillStyle = grad;
  ctx.fill();

  roundRectPath(ctx, 0.75, 0.75, 62.5, 62.5, 16.25);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(10, 45);
  ctx.lineTo(24.5, 19);
  ctx.lineTo(33.5, 33.5);
  ctx.lineTo(40, 24);
  ctx.lineTo(54, 45);
  ctx.strokeStyle = '#D4FF4F';
  ctx.lineWidth = 4.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(46.5, 15.5, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FF7A5C';
  ctx.fill();
  ctx.restore();
}

// ── 分区块绘制 ────────────────────────────────────────────

function paintBackground(ctx: Ctx): void {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

  const glow = (cx: number, cy: number, radius: number, color: string) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
  };
  glow(1010, 20, 760, 'rgba(212, 255, 79, 0.20)');
  glow(-40, 300, 640, 'rgba(56, 198, 244, 0.13)');
  glow(40, 1460, 720, 'rgba(154, 168, 255, 0.13)');

  roundRectPath(ctx, 28, 28, POSTER_WIDTH - 56, POSTER_HEIGHT - 56, 44);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function paintHeader(ctx: Ctx, model: PosterModel): void {
  drawLogo(ctx, PAD, 64, 64);

  setFont(ctx, 800, 34, 'num');
  ctx.fillStyle = C.text;
  drawTrackingText(ctx, 'MILEMARK', PAD + 82, 96, 3.4);

  setFont(ctx, 500, 18);
  ctx.fillStyle = C.muted;
  ctx.fillText('每一步，都算数', PAD + 82, 126);

  const pillText = `${model.isDemo ? '示例数据 · ' : ''}截至 ${model.today.replace(/-/g, '.')}`;
  setFont(ctx, 600, 19);
  const textW = ctx.measureText(pillText).width;
  const pillW = textW + 44;
  const pillH = 44;
  const pillX = RIGHT - pillW;
  const pillY = 74;

  roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = C.text2;
  ctx.fillText(pillText, pillX + 22, pillY + 29);
}

function paintHero(ctx: Ctx, model: PosterModel): void {
  // 眉题
  setFont(ctx, 700, 20);
  ctx.fillStyle = C.brand;
  const ebW = drawTrackingText(ctx, 'TRAINING REPORT', PAD, 204, 3.4);
  setFont(ctx, 500, 20);
  ctx.fillStyle = C.muted;
  ctx.fillText('· 运动战报', PAD + ebW + 16, 204);

  // 等级胶囊（右侧）
  const levelText = `Lv.${model.level.level} ${model.level.name}`;
  setFont(ctx, 700, 22);
  const levelTextW = ctx.measureText(levelText).width;
  const pillW = levelTextW + 62;
  const pillX = RIGHT - pillW;
  const pillY = 252;
  const pillH = 48;

  roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = C.brandSoft;
  ctx.fill();
  ctx.strokeStyle = C.brandBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pillX + 26, pillY + 24, 5, 0, Math.PI * 2);
  ctx.fillStyle = C.brand;
  ctx.fill();
  ctx.fillStyle = C.brandInk;
  ctx.fillText(levelText, pillX + 41, pillY + 31);

  // 昵称
  const maxNameW = pillX - PAD - 32;
  let nameSize = 72;
  setFont(ctx, 800, nameSize);
  while (nameSize > 40 && ctx.measureText(model.nickname).width > maxNameW) {
    nameSize -= 2;
    setFont(ctx, 800, nameSize);
  }
  const nameText = fitText(ctx, model.nickname, maxNameW);
  ctx.fillStyle = C.text;
  ctx.fillText(nameText, PAD, 298);

  // 副信息行
  drawRich(
    ctx,
    [
      { text: '加入 ', color: C.muted, weight: 500, size: 22 },
      { text: `${model.joinedDays} 天`, color: C.text2, weight: 700, size: 22 },
      { text: '   ·   ', color: C.muted2, weight: 500, size: 22 },
      { text: '已点亮 ', color: C.muted, weight: 500, size: 22 },
      { text: `${model.unlockedBadges}/${model.totalBadges}`, color: C.brand, weight: 700, size: 22 },
      { text: ' 枚徽章', color: C.muted, weight: 500, size: 22 },
    ],
    PAD,
    358,
  );
}

function paintStats(ctx: Ctx, model: PosterModel): void {
  const gap = 16;
  const cardW = (CONTENT_W - gap * (model.stats.length - 1)) / model.stats.length;
  const cardY = 398;
  const cardH = 156;

  model.stats.forEach((stat, i) => {
    const x = PAD + i * (cardW + gap);
    if (stat.accent) {
      roundRectPath(ctx, x, cardY, cardW, cardH, 26);
      const g = ctx.createLinearGradient(0, cardY, 0, cardY + cardH);
      g.addColorStop(0, 'rgba(212, 255, 79, 0.20)');
      g.addColorStop(1, 'rgba(212, 255, 79, 0.045)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = C.brandBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      drawCard(ctx, x, cardY, cardW, cardH, 26);
    }

    setFont(ctx, 600, 19);
    ctx.fillStyle = stat.accent ? 'rgba(233, 255, 178, 0.92)' : C.muted;
    ctx.fillText(stat.label, x + 22, cardY + 46);

    setFont(ctx, 600, 18);
    const unitW = ctx.measureText(stat.unit).width;
    const maxValueW = cardW - 44 - unitW - 8;

    let size = 80;
    setFont(ctx, 700, size, 'num');
    while (size > 40 && ctx.measureText(stat.value).width > maxValueW) {
      size -= 2;
      setFont(ctx, 700, size, 'num');
    }
    const valueText = fitText(ctx, stat.value, maxValueW);
    const valueW = ctx.measureText(valueText).width;
    const baseY = cardY + 128;

    ctx.fillStyle = stat.accent ? C.brand : C.text;
    ctx.fillText(valueText, x + 22, baseY);

    setFont(ctx, 600, 18);
    ctx.fillStyle = stat.accent ? 'rgba(233, 255, 178, 0.82)' : C.muted;
    ctx.fillText(stat.unit, x + 22 + valueW + 8, baseY);
  });
}

function paintSports(ctx: Ctx, model: PosterModel): void {
  const cardY = 578;
  const cardH = 330;
  drawCard(ctx, PAD, cardY, CONTENT_W, cardH, 32);

  setFont(ctx, 700, 24);
  ctx.fillStyle = C.text;
  ctx.textAlign = 'left';
  ctx.fillText('项目分布', INNER_LEFT, cardY + 42);

  setFont(ctx, 500, 17);
  ctx.fillStyle = C.muted2;
  ctx.textAlign = 'right';
  ctx.fillText('按打卡次数占比', INNER_RIGHT, cardY + 40);
  ctx.textAlign = 'left';

  // 圆环
  const cx = 214;
  const cy = cardY + 190;
  const ringR = 92;
  const ringW = 30;

  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.strokeStyle = C.ringTrack;
  ctx.lineWidth = ringW;
  ctx.stroke();

  const activeRows = model.sportRows.filter((row) => row.sessions > 0);
  const gapRad = activeRows.length > 1 ? 0.03 : 0;
  let angle = -Math.PI / 2;
  for (const row of activeRows) {
    const sweep = row.share * Math.PI * 2;
    const start = angle + gapRad / 2;
    const end = angle + sweep - gapRad / 2;
    if (end > start) {
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, start, end);
      ctx.strokeStyle = row.color;
      ctx.lineWidth = ringW;
      ctx.lineCap = 'butt';
      ctx.stroke();
    }
    angle += sweep;
  }

  // 圆环中心
  ctx.textAlign = 'center';
  setFont(ctx, 700, 68, 'num');
  ctx.fillStyle = C.text;
  ctx.fillText(formatInt(model.sportTotal), cx, cy + 8);
  setFont(ctx, 500, 17);
  ctx.fillStyle = C.muted;
  ctx.fillText('总打卡', cx, cy + 38);
  ctx.textAlign = 'left';

  // 图例
  const lx = 352;
  const rowsTop = cardY + 60;
  const rowH = 42;
  model.sportRows.forEach((row, i) => {
    const baseY = rowsTop + i * rowH + 27;
    const empty = row.sessions === 0;

    if (i < model.sportRows.length - 1) {
      ctx.beginPath();
      ctx.moveTo(lx, rowsTop + (i + 1) * rowH);
      ctx.lineTo(INNER_RIGHT, rowsTop + (i + 1) * rowH);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(lx + 6, baseY - 7, 6, 0, Math.PI * 2);
    ctx.fillStyle = empty ? 'rgba(255, 255, 255, 0.16)' : row.color;
    ctx.fill();

    setFont(ctx, 600, 21);
    ctx.fillStyle = empty ? C.muted2 : C.text;
    ctx.fillText(row.name, lx + 24, baseY);

    if (empty) {
      setFont(ctx, 600, 20);
      ctx.fillStyle = C.muted2;
      ctx.textAlign = 'right';
      ctx.fillText('—', INNER_RIGHT, baseY);
      ctx.textAlign = 'left';
      return;
    }

    setFont(ctx, 600, 22, 'num');
    ctx.fillStyle = C.text;
    const totalW = ctx.measureText(row.total).width;
    ctx.textAlign = 'right';
    ctx.fillText(row.total, INNER_RIGHT, baseY);

    setFont(ctx, 500, 18);
    ctx.fillStyle = C.muted;
    ctx.fillText(`${row.sessions} 次`, INNER_RIGHT - totalW - 14, baseY - 1);
    ctx.textAlign = 'left';
  });
}

function paintHeatmap(ctx: Ctx, model: PosterModel): void {
  const cardY = 920;
  const cardH = 340;
  drawCard(ctx, PAD, cardY, CONTENT_W, cardH, 32);

  setFont(ctx, 700, 24);
  ctx.fillStyle = C.text;
  ctx.textAlign = 'left';
  ctx.fillText(`近 ${model.heatmapWeeks} 周训练热力图`, INNER_LEFT, cardY + 42);

  drawRich(
    ctx,
    [
      { text: '活跃 ', color: C.muted, weight: 500, size: 18 },
      { text: formatInt(model.heatmapActiveDays), color: C.brand, weight: 700, size: 24, family: 'num' },
      { text: ' 天  ·  最长连续 ', color: C.muted, weight: 500, size: 18 },
      { text: formatInt(model.longestStreak), color: C.brand, weight: 700, size: 24, family: 'num' },
      { text: ' 天', color: C.muted, weight: 500, size: 18 },
    ],
    INNER_RIGHT,
    cardY + 41,
    'right',
  );

  const gridX = INNER_LEFT;
  const gridW = INNER_RIGHT - INNER_LEFT;
  const gridY = cardY + 90;
  const weeks = model.heatmapWeeks;
  const gap = 5;
  const cell = (gridW - gap * (weeks - 1)) / weeks;

  // 月份标签
  setFont(ctx, 500, 16);
  ctx.fillStyle = C.muted2;
  for (const label of model.heatmap.labels) {
    const x = gridX + label.index * (cell + gap) + 2;
    const textW = ctx.measureText(label.text).width;
    if (x + textW > INNER_RIGHT) {
      ctx.textAlign = 'right';
      ctx.fillText(label.text, INNER_RIGHT, cardY + 78);
      ctx.textAlign = 'left';
    } else {
      ctx.fillText(label.text, x, cardY + 78);
    }
  }

  // 网格
  model.heatmap.columns.forEach((col, ci) => {
    col.days.forEach((day, di) => {
      const x = gridX + ci * (cell + gap);
      const y = gridY + di * (cell + gap);
      ctx.fillStyle = day.isFuture ? 'rgba(255, 255, 255, 0.022)' : HEAT_FILLS[day.level];
      roundRectPath(ctx, x, y, cell, cell, 7);
      ctx.fill();
    });
  });
}

function paintFooter(ctx: Ctx, model: PosterModel): void {
  roundRectPath(ctx, PAD, 1302, 40, 6, 3);
  ctx.fillStyle = C.brand;
  ctx.fill();

  setFont(ctx, 800, 32);
  ctx.fillStyle = C.text;
  ctx.fillText('每一步，都算数', PAD, 1344);

  setFont(ctx, 500, 17);
  ctx.fillStyle = C.muted2;
  drawTrackingText(ctx, 'MILEMARK · 运动打卡与里程碑', PAD, 1376, 1.4);

  // 右侧胶囊：当前连续天数
  const streak = model.currentStreak;
  const withDot = streak > 0;
  const pillText = withDot ? `当前连续 ${streak} 天` : '今天就开始';
  setFont(ctx, 700, 21);
  const textW = ctx.measureText(pillText).width;
  const pillW = withDot ? textW + 62 : textW + 48;
  const pillH = 52;
  const pillX = RIGHT - pillW;
  const pillY = 1300;

  roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = withDot ? C.brandSoft : 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = withDot ? C.brandBorder : 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const baseY = pillY + 33;
  if (withDot) {
    ctx.beginPath();
    ctx.arc(pillX + 26, pillY + 26, 5, 0, Math.PI * 2);
    ctx.fillStyle = C.brand;
    ctx.fill();
    ctx.fillStyle = '#e6ff9e';
    ctx.fillText(pillText, pillX + 41, baseY);
  } else {
    ctx.fillStyle = C.text2;
    ctx.fillText(pillText, pillX + 24, baseY);
  }
}

// ── 字体与导出 ────────────────────────────────────────────

const FONT_SAMPLE =
  '运动战报每一步，都算数打卡次数累计时长消耗热量千卡活跃天项目分布按占比总加入已点亮枚徽章截至示例数据近周训练热力图最长连续当前就开开始年月个跑步游泳滑雪引体向上骑行徒步初行者进阶者挑战者突破者传奇与里程碑' +
  ' ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,/%·—';

async function ensureFonts(sample: string): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const specs = [
    { weight: 500, family: SANS_FAMILY },
    { weight: 600, family: SANS_FAMILY },
    { weight: 700, family: SANS_FAMILY },
    { weight: 800, family: SANS_FAMILY },
    { weight: 600, family: NUM_FAMILY },
    { weight: 700, family: NUM_FAMILY },
    { weight: 800, family: NUM_FAMILY },
  ];
  try {
    await Promise.all(
      specs.map((s) => document.fonts.load(`${s.weight} 24px "${s.family}"`, sample)),
    );
    await document.fonts.ready;
  } catch {
    // 字体未就绪时回退到系统字体，不阻塞海报生成
  }
}

/** 在 1080×1440 画布上绘制海报（字体按需预加载，需在浏览器环境调用） */
export async function drawPoster(canvas: HTMLCanvasElement, model: PosterModel): Promise<void> {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器不支持 Canvas 绘制');

  const sample = `${FONT_SAMPLE}${model.nickname}${model.sportRows
    .map((r) => r.name)
    .join('')}${model.heatmap.labels.map((l) => l.text).join('')}`;
  await ensureFonts(sample);

  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  paintBackground(ctx);
  paintHeader(ctx, model);
  paintHero(ctx, model);
  paintStats(ctx, model);
  paintSports(ctx, model);
  paintHeatmap(ctx, model);
  paintFooter(ctx, model);
}

export function posterToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('海报生成失败'));
      }, 'image/png');
    } catch (err) {
      reject(err instanceof Error ? err : new Error('海报生成失败'));
    }
  });
}
