import { useId, type CSSProperties, type ReactNode } from 'react';
import {
  Activity,
  BatteryLow,
  Bike,
  Dumbbell,
  Flame,
  HeartPulse,
  Laugh,
  Mountain,
  MountainSnow,
  PersonStanding,
  Smile,
  Timer,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { MoodId, SportIconKey } from '../types';

export function LogoMark({ size = 32 }: { size?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="logo-mark">
      <defs>
        <linearGradient id={`lm-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1D2C42" />
          <stop offset="1" stopColor="#0A0E15" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="17" fill={`url(#lm-${id})`} />
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="16.25" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="1.5" />
      <path
        d="M10 45 24.5 19 33.5 33.5 40 24 54 45"
        fill="none"
        stroke="#D4FF4F"
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="46.5" cy="15.5" r="4.2" fill="#FF7A5C" />
    </svg>
  );
}

interface GlyphProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
  style?: CSSProperties;
}

function Svg({
  size = 24,
  strokeWidth = 1.9,
  className,
  style,
  children,
}: GlyphProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const LUCIDE_SPORT_ICONS: Partial<Record<SportIconKey, LucideIcon>> = {
  ski: MountainSnow,
  cycle: Bike,
  hike: Mountain,
  dumbbell: Dumbbell,
  'heart-pulse': HeartPulse,
  flame: Flame,
  activity: Activity,
  timer: Timer,
  yoga: PersonStanding,
};

/** 运动图标：跑步、游泳、引体为手绘线条；其余复用 Lucide */
export function SportGlyph({
  icon,
  size = 24,
  strokeWidth = 1.9,
  className,
}: {
  icon: SportIconKey;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const Lucide = LUCIDE_SPORT_ICONS[icon];
  if (Lucide) {
    return <Lucide size={size} strokeWidth={strokeWidth} aria-hidden="true" className={className} />;
  }
  switch (icon) {
    case 'run':
      return (
        <Svg size={size} strokeWidth={strokeWidth} className={className}>
          <circle cx="15.3" cy="4.5" r="2" />
          <path d="M13.6 8.1 11.4 12.7l3 2.2 1.5 4.6" />
          <path d="M11.4 12.7 8.3 14.7 6.2 17.8" />
          <path d="M13.2 9.4l3.3.8 1.9-2" />
          <path d="M12.9 9.6l-2.8.8-1.4 2.2" />
        </Svg>
      );
    case 'swim':
      return (
        <Svg size={size} strokeWidth={strokeWidth} className={className}>
          <circle cx="8.6" cy="7.6" r="2.1" />
          <path d="M10.9 9.8c2.2-2.6 5.5-2.6 7.3-.3l-2.2 2.1" />
          <path d="M3 14.7c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0 3 1.5 4.5 0" />
          <path d="M3 19.2c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0 3 1.5 4.5 0" />
        </Svg>
      );
    case 'pullup':
      return (
        <Svg size={size} strokeWidth={strokeWidth} className={className}>
          <path d="M3.2 3.8h17.6" />
          <path d="M8.2 3.8v1.6c0 1.7 1.6 3 3.8 3s3.8-1.3 3.8-3V3.8" />
          <circle cx="12" cy="11.4" r="2.1" />
          <path d="M12 13.5v3.2l2.3 1.3.7 2.6" />
          <path d="M12 16.7l-2.2 1.5-.5 2.4" />
        </Svg>
      );
    default:
      return null;
  }
}

const MOOD_ICONS: Record<MoodId, LucideIcon> = {
  easy: Smile,
  good: Laugh,
  push: Zap,
  burn: BatteryLow,
};

export function MoodGlyph({ mood, size = 18 }: { mood: MoodId; size?: number }) {
  const Icon = MOOD_ICONS[mood];
  return <Icon size={size} strokeWidth={2} aria-hidden="true" />;
}
