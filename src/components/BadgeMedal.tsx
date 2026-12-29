import type { CSSProperties } from 'react';
import {
  ArrowUpFromLine,
  Award,
  Bike,
  CalendarCheck,
  CalendarHeart,
  Compass,
  Crown,
  Droplets,
  Flag,
  Flame,
  Footprints,
  Gauge,
  Hammer,
  Infinity as InfinityIcon,
  Layers,
  Map as MapIcon,
  Medal,
  Milestone,
  Mountain,
  MountainSnow,
  Repeat,
  Rocket,
  Route,
  Ship,
  Shield,
  Signpost,
  Snowflake,
  Sparkles,
  ThumbsUp,
  Timer,
  TrendingDown,
  Trees,
  Trophy,
  Waves,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { TIER_META, type BadgeDef, type BadgeIconName } from '../data/badges';

const BADGE_ICONS: Record<BadgeIconName, LucideIcon> = {
  footprints: Footprints,
  flame: Flame,
  'calendar-check': CalendarCheck,
  'calendar-heart': CalendarHeart,
  trophy: Trophy,
  sparkles: Sparkles,
  flag: Flag,
  route: Route,
  award: Award,
  milestone: Milestone,
  medal: Medal,
  infinity: InfinityIcon,
  waves: Waves,
  droplets: Droplets,
  timer: Timer,
  compass: Compass,
  repeat: Repeat,
  ship: Ship,
  'mountain-snow': MountainSnow,
  snowflake: Snowflake,
  wind: Wind,
  'trending-down': TrendingDown,
  map: MapIcon,
  shield: Shield,
  'arrow-up-from-line': ArrowUpFromLine,
  'thumbs-up': ThumbsUp,
  layers: Layers,
  zap: Zap,
  hammer: Hammer,
  crown: Crown,
  bike: Bike,
  gauge: Gauge,
  rocket: Rocket,
  trees: Trees,
  signpost: Signpost,
  mountain: Mountain,
};

interface Props {
  badge: BadgeDef;
  size?: number;
  unlocked?: boolean;
  celebrate?: boolean;
  className?: string;
}

/** 里程碑徽章：解锁后呈现金属质感圆章，未解锁为暗色石章 */
export function BadgeMedal({ badge, size = 56, unlocked = true, celebrate = false, className = '' }: Props) {
  const Icon = BADGE_ICONS[badge.icon] ?? Award;
  const tier = TIER_META[badge.tier];
  const style = { width: size, height: size } as CSSProperties;

  if (!unlocked) {
    return (
      <span className={`medal medal-locked ${className}`} style={style} aria-hidden="true">
        <Icon size={Math.round(size * 0.42)} strokeWidth={2} />
      </span>
    );
  }

  return (
    <span
      className={`medal medal-unlocked ${celebrate ? 'medal-celebrate' : ''} ${className}`}
      style={{
        ...style,
        background: tier.gradient,
        color: tier.ink,
        boxShadow: `0 ${Math.round(size * 0.12)}px ${Math.round(size * 0.34)}px -${Math.round(
          size * 0.08,
        )}px ${tier.glow}, inset 0 ${Math.max(1, Math.round(size * 0.045))}px 0 rgba(255,255,255,0.5), inset 0 -${Math.max(
          2,
          Math.round(size * 0.07),
        )}px 0 rgba(0,0,0,0.18)`,
      }}
      aria-hidden="true"
    >
      <span className="medal-ring" />
      <Icon size={Math.round(size * 0.44)} strokeWidth={2.2} />
    </span>
  );
}
