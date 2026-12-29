import type { CSSProperties } from 'react';
import { primaryMetric, sportConfig, workoutCardMeta, workoutTitle } from '../data/sports';
import type { CustomSport, Workout } from '../types';
import { SportGlyph } from './glyphs';

interface Props {
  workout: Workout;
  onClick: () => void;
  showNote?: boolean;
  customSports?: readonly CustomSport[];
}

export function WorkoutCard({ workout, onClick, showNote = true, customSports = [] }: Props) {
  const sport = sportConfig(workout.sport, customSports);
  const primary = primaryMetric(workout, customSports);
  const title = workoutTitle(workout, customSports);
  const meta = workoutCardMeta(workout, customSports);
  const style = {
    '--c': sport.color,
    '--c-soft': sport.soft,
    '--c-border': sport.border,
  } as CSSProperties;

  return (
    <button type="button" className="workout-card" style={style} onClick={onClick}>
      <span className="workout-icon">
        <SportGlyph icon={sport.icon} size={22} />
      </span>
      <span className="workout-main">
        <span className="workout-title-row">
          <span className="workout-title">{title}</span>
          <span className="workout-en">{sport.en}</span>
        </span>
        <span className="workout-meta">{meta.join(' · ')}</span>
        {showNote && workout.note ? <span className="workout-note">{workout.note}</span> : null}
      </span>
      <span className="workout-side">
        <span className="workout-value">
          {primary.value}
          <small>{primary.unit}</small>
        </span>
      </span>
    </button>
  );
}
