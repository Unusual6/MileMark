import { useId, useState, type CSSProperties } from 'react';
import { Check } from 'lucide-react';
import {
  CUSTOM_METRICS,
  CUSTOM_SPORT_COLORS,
  CUSTOM_SPORT_ICONS,
  MAX_CUSTOM_SPORTS,
  customSportConfig,
} from '../data/sports';
import { actions } from '../store/useAppState';
import type { CustomSport, SportIconKey, SportMetric } from '../types';
import { SportGlyph } from './glyphs';

interface Props {
  customSports: readonly CustomSport[];
  onCreated?: (sport: CustomSport) => void;
  onCancel?: () => void;
  submitLabel?: string;
}

/** 创建自定义运动类型（名称、图标、颜色、记录方式） */
export function CustomSportForm({
  customSports,
  onCreated,
  onCancel,
  submitLabel = '创建运动',
}: Props) {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<SportIconKey>(CUSTOM_SPORT_ICONS[0].key);
  const [color, setColor] = useState<string>(CUSTOM_SPORT_COLORS[6]);
  const [metric, setMetric] = useState<SportMetric>('duration');
  const [error, setError] = useState('');
  const idPrefix = useId().replace(/:/g, '');

  const preview = customSportConfig({
    id: 'custom-preview',
    name: name.trim() || '运动名称',
    icon,
    color,
    metric,
    createdAt: 0,
  });
  const metricHint = CUSTOM_METRICS.find((m) => m.id === metric)?.hint ?? '';
  const style = {
    '--pc': preview.color,
    '--pc-soft': preview.soft,
    '--pc-border': preview.border,
    '--pc-glow': preview.glow,
  } as CSSProperties;

  function submit() {
    const res = actions.addCustomSport({ name, icon, color, metric });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError('');
    setName('');
    onCreated?.(res.sport);
  }

  return (
    <div className="custom-form" style={style}>
      <div className="custom-preview">
        <span className="custom-preview-icon">
          <SportGlyph icon={icon} size={22} />
        </span>
        <span className="custom-preview-text">
          <strong>{name.trim() || '运动名称'}</strong>
          <small>{metricHint}</small>
        </span>
        <span className="custom-preview-count">
          {customSports.length}/{MAX_CUSTOM_SPORTS}
        </span>
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${idPrefix}-name`}>
          运动名称 <span className="req">必填</span>
        </label>
        <input
          id={`${idPrefix}-name`}
          className={`text-input ${error ? 'has-error' : ''}`}
          type="text"
          autoComplete="off"
          placeholder="例如：核心训练"
          maxLength={8}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              submit();
            }
          }}
        />
        {error ? (
          <p className="field-error">{error}</p>
        ) : (
          <p className="field-hint">最多 8 个字，支持中文、英文与数字</p>
        )}
      </div>

      <div className="field">
        <span className="field-label">图标</span>
        <div className="custom-icon-grid" role="radiogroup" aria-label="运动图标">
          {CUSTOM_SPORT_ICONS.map((item) => {
            const active = item.key === icon;
            return (
              <button
                key={item.key}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={item.label}
                title={item.label}
                className={`custom-icon-opt ${active ? 'is-active' : ''}`}
                onClick={() => setIcon(item.key)}
              >
                <SportGlyph icon={item.key} size={18} />
              </button>
            );
          })}
        </div>
      </div>

      <div className="field">
        <span className="field-label">主题颜色</span>
        <div className="custom-color-row" role="radiogroup" aria-label="主题颜色">
          {CUSTOM_SPORT_COLORS.map((c, i) => {
            const active = c === color;
            return (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={`颜色 ${i + 1}`}
                className={`custom-color-dot ${active ? 'is-active' : ''}`}
                style={{ '--dot': c } as CSSProperties}
                onClick={() => setColor(c)}
              />
            );
          })}
        </div>
      </div>

      <div className="field">
        <span className="field-label">记录方式</span>
        <div className="custom-metric-row" role="radiogroup" aria-label="记录方式">
          {CUSTOM_METRICS.map((m) => {
            const active = m.id === metric;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`custom-metric-opt ${active ? 'is-active' : ''}`}
                onClick={() => setMetric(m.id)}
              >
                <strong>{m.label}</strong>
                <small>{m.hint}</small>
              </button>
            );
          })}
        </div>
      </div>

      <div className="custom-form-actions">
        {onCancel ? (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            取消
          </button>
        ) : null}
        <button type="button" className="btn btn-primary" onClick={submit}>
          <Check size={17} strokeWidth={2.6} />
          {submitLabel}
        </button>
      </div>
    </div>
  );
}
