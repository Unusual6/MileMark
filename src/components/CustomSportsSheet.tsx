import { useState, type CSSProperties } from 'react';
import { Dumbbell, Plus, Trash2 } from 'lucide-react';
import { CUSTOM_METRICS, customSportConfig } from '../data/sports';
import { actions } from '../store/useAppState';
import type { CustomSport, Workout } from '../types';
import { Sheet, type ConfirmOptions } from './Sheet';
import { CustomSportForm } from './CustomSportForm';
import { SportGlyph } from './glyphs';

interface Props {
  customSports: readonly CustomSport[];
  workouts: readonly Workout[];
  onClose: () => void;
  askConfirm: (options: ConfirmOptions) => void;
  showToast: (text: string) => void;
}

/** 自定义运动类型管理抽屉 */
export function CustomSportsSheet({ customSports, workouts, onClose, askConfirm, showToast }: Props) {
  const [showForm, setShowForm] = useState(false);

  function handleDelete(sport: CustomSport) {
    const count = workouts.filter((w) => w.sport === sport.id).length;
    if (count > 0) {
      showToast(`该类型下还有 ${count} 条训练记录，无法删除`);
      return;
    }
    askConfirm({
      title: `删除「${sport.name}」？`,
      message: '删除后该类型将从运动列表中移除，不影响其他记录。',
      confirmText: '删除',
      danger: true,
      onConfirm: () => {
        const res = actions.removeCustomSport(sport.id);
        if (!res.ok) {
          showToast(res.error);
          return;
        }
        showToast(`已删除「${sport.name}」`);
      },
    });
  }

  return (
    <Sheet
      onClose={onClose}
      title="自定义运动类型"
      subtitle="创建专属项目，记录每一种热爱"
      className="custom-sport-sheet"
      footer={
        showForm ? undefined : (
          <button type="button" className="btn btn-primary btn-block" onClick={() => setShowForm(true)}>
            <Plus size={18} strokeWidth={2.4} />
            新增运动类型
          </button>
        )
      }
    >
      {showForm ? (
        <CustomSportForm
          customSports={customSports}
          submitLabel="创建运动"
          onCancel={() => setShowForm(false)}
          onCreated={(sport) => {
            setShowForm(false);
            showToast(`已创建「${sport.name}」`);
          }}
        />
      ) : (
        <>
          {customSports.length === 0 ? (
            <div className="custom-empty">
              <span className="custom-empty-icon">
                <Dumbbell size={22} />
              </span>
              <p>还没有自定义运动</p>
              <small>可以创建力量训练、瑜伽、跳绳等专属项目，打卡与统计会自动适配</small>
            </div>
          ) : (
            <div className="custom-manage-list">
              {customSports.map((c) => {
                const cfg = customSportConfig(c);
                const count = workouts.filter((w) => w.sport === c.id).length;
                const style = {
                  '--sc': cfg.color,
                  '--sc-soft': cfg.soft,
                  '--sc-border': cfg.border,
                } as CSSProperties;
                const metricLabel =
                  CUSTOM_METRICS.find((m) => m.id === c.metric)?.label ?? '时长';
                return (
                  <div className="custom-manage-row" key={c.id} style={style}>
                    <span className="custom-manage-icon">
                      <SportGlyph icon={c.icon} size={19} />
                    </span>
                    <span className="custom-manage-main">
                      <strong>{c.name}</strong>
                      <small>
                        {metricLabel}记录 · {count > 0 ? `${count} 次训练` : '暂无记录'}
                      </small>
                    </span>
                    <button
                      type="button"
                      className="icon-btn custom-manage-del"
                      aria-label={`删除 ${c.name}`}
                      onClick={() => handleDelete(c)}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          <p className="custom-sheet-note">
            自定义运动最多 12 个，已有训练记录的类型无法删除，删除前需先移除相关记录。
          </p>
        </>
      )}
    </Sheet>
  );
}
