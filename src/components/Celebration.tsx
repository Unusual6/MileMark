import { useEffect, useMemo, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles } from 'lucide-react';
import { CATEGORY_LABELS, TIER_META, type BadgeStatus } from '../data/badges';
import { BadgeMedal } from './BadgeMedal';

interface ConfettiPiece {
  x: number;
  delay: number;
  duration: number;
  color: string;
  dx: number;
  rot: number;
  w: number;
  h: number;
  radius: string;
}

const CONFETTI_COLORS = ['#D4FF4F', '#38C6F4', '#FF7A5C', '#FFC857', '#9AA8FF', '#F472B6', '#4ADE80', '#FFFFFF'];

function buildPieces(seedText: string): ConfettiPiece[] {
  let seed = 7;
  for (let i = 0; i < seedText.length; i += 1) seed = (seed * 31 + seedText.charCodeAt(i)) % 100000;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  return Array.from({ length: 46 }, () => {
    const round = rand() > 0.62;
    const w = round ? 7 + rand() * 5 : 6 + rand() * 5;
    const h = round ? w : 10 + rand() * 12;
    return {
      x: rand() * 100,
      delay: rand() * 0.9,
      duration: 2.4 + rand() * 1.8,
      color: CONFETTI_COLORS[Math.floor(rand() * CONFETTI_COLORS.length)],
      dx: (rand() - 0.5) * 140,
      rot: 360 + rand() * 720,
      w,
      h,
      radius: round ? '50%' : '2px',
    };
  });
}

interface Props {
  badges: BadgeStatus[] | null;
  onClose: () => void;
}

export function Celebration({ badges, onClose }: Props) {
  const active = Boolean(badges && badges.length > 0);
  const seed = badges?.[0]?.id ?? 'none';
  const pieces = useMemo(() => buildPieces(seed), [seed]);

  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [active, onClose]);

  if (!badges || badges.length === 0) return null;
  const primary = badges[0];
  const more = badges.slice(1);
  const tier = TIER_META[primary.tier];

  return createPortal(
    <div className="celebrate-layer" role="dialog" aria-modal="true" aria-label="新里程碑解锁">
      <div className="celebrate-dim" />
      <div className="celebrate-confetti" aria-hidden="true">
        {pieces.map((p, i) => (
          <span
            key={i}
            className="confetti-piece"
            style={
              {
                left: `${p.x}%`,
                width: p.w,
                height: p.h,
                background: p.color,
                borderRadius: p.radius,
                '--dx': `${p.dx}px`,
                '--rot': `${p.rot}deg`,
                '--dur': `${p.duration}s`,
                '--delay': `${p.delay}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className="celebrate-card">
        <div className="celebrate-aura" style={{ background: `radial-gradient(circle, ${tier.glow}, transparent 68%)` }} />
        <p className="celebrate-kicker">
          <Sparkles size={14} />
          MILESTONE UNLOCKED
        </p>
        <h2 className="celebrate-heading">新里程碑解锁</h2>

        <div className="celebrate-medal">
          <span className="celebrate-rings" aria-hidden="true" />
          <BadgeMedal badge={primary} size={136} celebrate />
        </div>

        <p className="celebrate-meta">
          {tier.label}徽章 · {CATEGORY_LABELS[primary.category]}
        </p>
        <h3 className="celebrate-name">{primary.name}</h3>
        <p className="celebrate-desc">{primary.desc}</p>

        {more.length > 0 ? (
          <div className="celebrate-more">
            <span>同时解锁</span>
            <div className="celebrate-more-list">
              {more.map((b) => (
                <span className="celebrate-more-item" key={b.id}>
                  <BadgeMedal badge={b} size={28} />
                  {b.name}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <button type="button" className="btn btn-primary btn-lg btn-block celebrate-btn" onClick={onClose}>
          太棒了
        </button>
      </div>
    </div>,
    document.body,
  );
}
