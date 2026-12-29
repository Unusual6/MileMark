import type { CSSProperties } from 'react';
import { SPORTS, primaryMetric, workoutCardMeta, workoutTitle } from '../data/sports';
import type { Workout } from '../types';
import { SportGlyph } from './glyphs';

interface Props {
  workout: Workout;
  onClick: () => void;
  showNote?: boolean;
}

export function WorkoutCard({ workout, onClick, showNote = true }: Props) {
  const sport = SPORTS[workout.sport];
  const primary = primaryMetric(workout);
  const title = workoutTitle(workout);
  const meta = workoutCardMeta(workout);
  const style = {
    '--c': sport.color,
    '--c-soft': sport.soft,
    '--c-border': sport.border,
  } as CSSProperties;

  return (
    <button type="button" className="workout-card" style={style} onClick={onClick}>
      <span className="workout-icon">
        <SportGlyph sport={workout.sport} size={22} />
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
