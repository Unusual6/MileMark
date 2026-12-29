import type { CSSProperties } from 'react';
import { CircleCheckBig, Lock } from 'lucide-react';
import {
  CATEGORY_LABELS,
  TIER_META,
  formatBadgeRemaining,
  formatBadgeValue,
  progressPercent,
  type BadgeStatus,
} from '../data/badges';
import { formatFullDate } from '../lib/date';
import { BadgeMedal } from './BadgeMedal';
import { Sheet } from './Sheet';

interface Props {
  badge: BadgeStatus;
  unlockDate?: string;
  onClose: () => void;
}

export function BadgeDetailSheet({ badge, unlockDate, onClose }: Props) {
  const tier = TIER_META[badge.tier];
  const percent = progressPercent(badge);

  return (
    <Sheet
      onClose={onClose}
      title="徽章详情"
      className="badge-sheet"
      footer={
        <button type="button" className="btn btn-primary btn-lg btn-block" onClick={onClose}>
          {badge.unlocked ? '太棒了' : '继续加油'}
        </button>
      }
    >
      <div className="badge-detail" style={{ '--tier-glow': tier.glow } as CSSProperties}>
        <div className="badge-detail-medal">
          <span className={`badge-detail-halo ${badge.unlocked ? 'is-on' : ''}`} aria-hidden="true" />
          <BadgeMedal badge={badge} size={116} unlocked={badge.unlocked} celebrate={badge.unlocked} />
        </div>

        <div className="badge-detail-tags">
          <span className={`tier-pill tier-${badge.tier}`}>{tier.label}徽章</span>
          <span className="soft-pill">{CATEGORY_LABELS[badge.category]}</span>
        </div>

        <h2 className="badge-detail-name">{badge.name}</h2>
        <p className="badge-detail-desc">{badge.desc}</p>

        <div className="badge-detail-progress">
          <div className="badge-progress-row">
            <span>{badge.unlocked ? '已达成目标' : '当前进度'}</span>
            <strong>{badge.unlocked ? '100%' : `${percent}%`}</strong>
          </div>
          <div className="bar bar-lg">
            <span style={{ width: `${badge.unlocked ? 100 : badge.progress * 100}%` }} />
          </div>
          <div className="badge-progress-row small">
            <span>
              {badge.unlocked
                ? `达成 ${formatBadgeValue(Math.max(badge.value, badge.metric.target), badge.unit)}`
                : `${formatBadgeValue(badge.value, badge.unit)} / ${formatBadgeValue(
                    badge.metric.target,
                    badge.unit,
                  )}`}
            </span>
            {!badge.unlocked ? (
              <span>还差 {formatBadgeRemaining(badge.remaining, badge.unit)}</span>
            ) : null}
          </div>
        </div>

        <div className={`badge-detail-status ${badge.unlocked ? 'is-unlocked' : ''}`}>
          {badge.unlocked ? (
            <>
              <CircleCheckBig size={18} />
              <span>{unlockDate ? `已于 ${formatFullDate(unlockDate)} 解锁` : '已解锁'}</span>
            </>
          ) : (
            <>
              <Lock size={16} />
              <span>继续训练，达成目标后自动点亮这枚徽章</span>
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}
