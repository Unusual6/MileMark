import type { CSSProperties } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import {
  SPORTS,
  moodMeta,
  primaryMetric,
  workoutDetailItems,
  workoutTitle,
} from '../data/sports';
import { formatFullDate, weekdayShort } from '../lib/date';
import type { Workout } from '../types';
import { MoodGlyph, SportGlyph } from './glyphs';
import { Sheet } from './Sheet';

interface Props {
  workout: Workout;
  onClose: () => void;
  onEdit: (workout: Workout) => void;
  onDelete: (workout: Workout) => void;
}

export function WorkoutDetailSheet({ workout, onClose, onEdit, onDelete }: Props) {
  const sport = SPORTS[workout.sport];
  const primary = primaryMetric(workout);
  const mood = moodMeta(workout.mood);
  const items = workoutDetailItems(workout);
  const style = {
    '--c': sport.color,
    '--c-soft': sport.soft,
    '--c-border': sport.border,
  } as CSSProperties;

  return (
    <Sheet
      onClose={onClose}
      title="记录详情"
      subtitle={`${formatFullDate(workout.date)} · ${weekdayShort(workout.date)}`}
      className="detail-sheet"
      footer={
        <div className="detail-actions">
          <button type="button" className="btn btn-danger-ghost" onClick={() => onDelete(workout)}>
            <Trash2 size={17} />
            删除
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onEdit(workout)}>
            <Pencil size={17} />
            编辑记录
          </button>
        </div>
      }
    >
      <div style={style}>
        <div className="detail-hero">
          <div className="detail-hero-top">
            <span className="detail-sport">
              <SportGlyph sport={workout.sport} size={17} />
              {sport.name}
              <small>{sport.en}</small>
            </span>
            <span
              className="mood-chip"
              style={{ color: mood.color, background: `${mood.color}1F`, borderColor: `${mood.color}40` }}
            >
              <MoodGlyph mood={workout.mood} size={15} />
              {mood.label}
            </span>
          </div>
          <div className="detail-value">
            <span className="num">{primary.value}</span>
            <span className="unit">{primary.unit}</span>
          </div>
          <p className="detail-title">{workoutTitle(workout)}</p>
          <span className="detail-watermark" aria-hidden="true">
            <SportGlyph sport={workout.sport} size={132} strokeWidth={1.4} />
          </span>
        </div>

        <div className="detail-grid">
          {items.map((item) => (
            <div className="detail-cell" key={item.label}>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
            </div>
          ))}
        </div>

        {workout.note ? (
          <div className="detail-note">
            <span className="detail-note-label">训练笔记</span>
            <p>{workout.note}</p>
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}
