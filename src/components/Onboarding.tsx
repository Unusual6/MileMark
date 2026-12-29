import { useState, type CSSProperties } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Flame,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { CORE_SPORTS, PRESET_SPORT_IDS, SPORTS } from '../data/sports';
import { actions } from '../store/useAppState';
import type { SportId } from '../types';
import { LogoMark, SportGlyph } from './glyphs';

const GOAL_OPTIONS = [2, 3, 4, 5];

export function Onboarding() {
  const [step, setStep] = useState<0 | 1>(0);
  const [nickname, setNickname] = useState('');
  const [focus, setFocus] = useState<SportId[]>([...CORE_SPORTS]);
  const [goal, setGoal] = useState(4);
  const [error, setError] = useState('');

  function toggleFocus(id: SportId) {
    setError('');
    setFocus((prev) => {
      if (prev.includes(id)) return prev.filter((s) => s !== id);
      return PRESET_SPORT_IDS.filter((s) => s === id || prev.includes(s));
    });
  }

  function finish() {
    if (focus.length === 0) {
      setError('至少选择一个常练项目');
      return;
    }
    actions.completeOnboarding({ nickname, weeklyGoal: goal, focusSports: focus });
  }

  if (step === 0) {
    return (
      <div className="onboarding ob-intro">
        <div className="ob-aura" aria-hidden="true" />
        <div className="ob-brand">
          <LogoMark size={44} />
          <span>MILEMARK</span>
        </div>

        <div className="ob-hero">
          <p className="eyebrow">每一步，都算数</p>
          <h1>
            把每一次训练，
            <br />
            刻成看得见的<span>里程碑</span>
          </h1>
          <p className="ob-lead">
            游泳、滑雪、引体向上、徒步，还能自定义专属项目……记录每一次出发，让坚持被看见。
          </p>
        </div>

        <div className="ob-sports" aria-hidden="true">
          {PRESET_SPORT_IDS.map((id, i) => {
            const s = SPORTS[id];
            return (
              <span
                key={id}
                className="ob-sport-orb"
                style={
                  {
                    '--c': s.color,
                    '--c-soft': s.soft,
                    '--c-border': s.border,
                    '--i': i,
                  } as CSSProperties
                }
              >
                <SportGlyph icon={s.icon} size={21} />
                <em>{s.name}</em>
              </span>
            );
          })}
        </div>

        <ul className="ob-features">
          <li>
            <span className="ob-feature-icon">
              <Flame size={18} />
            </span>
            <div>
              <strong>轻松打卡</strong>
              <small>预设运动 + 自定义专属项目，自动计算配速与消耗</small>
            </div>
          </li>
          <li>
            <span className="ob-feature-icon">
              <Trophy size={18} />
            </span>
            <div>
              <strong>27 枚里程碑</strong>
              <small>从第一个引体到雪山大神，解锁瞬间都有专属庆祝</small>
            </div>
          </li>
          <li>
            <span className="ob-feature-icon">
              <TrendingUp size={18} />
            </span>
            <div>
              <strong>看得见的成长</strong>
              <small>热力图、月趋势与项目分布，记录每一点积累</small>
            </div>
          </li>
        </ul>

        <div className="ob-actions">
          <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => setStep(1)}>
            开始设置
            <ArrowRight size={19} />
          </button>
          <button type="button" className="ob-demo-btn" onClick={() => actions.loadDemo()}>
            先载入示例数据看看
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="onboarding ob-setup">
      <div className="ob-aura" aria-hidden="true" />
      <header className="ob-top">
        <button type="button" className="icon-btn" onClick={() => setStep(0)} aria-label="返回">
          <ArrowLeft size={20} />
        </button>
        <div className="ob-progress" aria-hidden="true">
          <span className="is-done" />
          <span className="is-active" />
        </div>
        <span className="ob-step">2 / 2</span>
      </header>

      <div className="ob-hero ob-hero-sm">
        <p className="eyebrow">SET UP</p>
        <h1>定制你的运动节奏</h1>
        <p className="ob-lead">让 MileMark 更懂你，之后随时可以在「我的」里调整。</p>
      </div>

      <div className="ob-form">
        <div className="field">
          <label className="field-label" htmlFor="ob-name">
            怎么称呼你 <span className="opt">选填</span>
          </label>
          <input
            id="ob-name"
            className="text-input"
            type="text"
            autoComplete="off"
            maxLength={12}
            placeholder="运动者"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
          />
        </div>

        <div className="field">
          <span className="field-label">
            常练项目 <span className="opt">可多选</span>
          </span>
          <div className="ob-sport-grid">
            {PRESET_SPORT_IDS.map((id) => {
              const s = SPORTS[id];
              const active = focus.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  className={`ob-sport-pick ${active ? 'is-active' : ''}`}
                  style={{ '--c': s.color, '--c-soft': s.soft } as CSSProperties}
                  onClick={() => toggleFocus(id)}
                >
                  <span className="ob-sport-check">{active ? <Check size={12} strokeWidth={3.2} /> : null}</span>
                  <span className="ob-sport-icon">
                    <SportGlyph icon={s.icon} size={20} />
                  </span>
                  <span className="ob-sport-name">{s.name}</span>
                </button>
              );
            })}
          </div>
          {error ? <p className="field-error">{error}</p> : null}
        </div>

        <div className="field">
          <span className="field-label">每周训练目标</span>
          <div className="ob-goal-row">
            {GOAL_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={goal === n}
                className={`ob-goal ${goal === n ? 'is-active' : ''}`}
                onClick={() => setGoal(n)}
              >
                <strong>{n}</strong>
                <span>次 / 周</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="ob-actions">
        <button type="button" className="btn btn-primary btn-lg btn-block" onClick={finish}>
          开启 MileMark
          <Sparkles size={18} />
        </button>
        <p className="ob-privacy">
          <ShieldCheck size={14} />
          数据仅保存在本机，无需注册账号
        </p>
      </div>
    </div>
  );
}
