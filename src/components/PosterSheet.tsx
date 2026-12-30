import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, ImageDown, LoaderCircle, Share2 } from 'lucide-react';
import type { BadgeStatus } from '../data/badges';
import { buildPosterModel, drawPoster, posterToBlob } from '../lib/poster';
import type { OverallStats } from '../lib/stats';
import type { AppState } from '../types';
import { Sheet } from './Sheet';

interface Props {
  state: AppState;
  stats: OverallStats;
  badges: BadgeStatus[];
  onClose: () => void;
  onExportJSON: () => void;
  showToast: (text: string) => void;
}

/** 是否支持通过系统分享面板分享图片文件（移动端浏览器 / 部分桌面浏览器） */
function supportsFileShare(): boolean {
  if (typeof navigator === 'undefined' || typeof File === 'undefined') return false;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const probe = new File([''], 'probe.png', { type: 'image/png' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PosterSheet({ state, stats, badges, onClose, onExportJSON, showToast }: Props) {
  const { profile, workouts } = state;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [painted, setPainted] = useState(false);
  const [busy, setBusy] = useState<'save' | 'share' | null>(null);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    setCanShare(supportsFileShare());
  }, []);

  const model = useMemo(
    () =>
      buildPosterModel({
        nickname: profile.nickname,
        joinedAt: profile.joinedAt,
        isDemo: profile.isDemo,
        stats,
        badges,
        workouts,
        customSports: profile.customSports ?? [],
      }),
    [
      profile.nickname,
      profile.joinedAt,
      profile.isDemo,
      profile.customSports,
      stats,
      badges,
      workouts,
    ],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    setPainted(false);
    drawPoster(canvas, model)
      .then(() => {
        if (!cancelled) setPainted(true);
      })
      .catch(() => {
        if (!cancelled) showToast('海报生成失败，请重试');
      });
    return () => {
      cancelled = true;
    };
  }, [model, showToast]);

  async function renderBlob(): Promise<Blob | null> {
    const canvas = canvasRef.current;
    if (!canvas || !painted) return null;
    try {
      return await posterToBlob(canvas);
    } catch {
      showToast('海报生成失败，请重试');
      return null;
    }
  }

  async function handleSave() {
    if (busy) return;
    setBusy('save');
    try {
      const blob = await renderBlob();
      if (!blob) return;
      downloadBlob(blob, model.filename);
      showToast('海报已保存，可在下载中查看');
    } finally {
      setBusy(null);
    }
  }

  async function handleShare() {
    if (busy) return;
    setBusy('share');
    try {
      const blob = await renderBlob();
      if (!blob) return;
      if (!canShare) {
        downloadBlob(blob, model.filename);
        showToast('当前浏览器不支持直接分享，已改为保存海报');
        return;
      }
      const file = new File([blob], model.filename, { type: 'image/png' });
      await navigator.share({
        files: [file],
        title: 'MileMark 运动海报',
        text: `${model.nickname} 的运动成绩单 · 每一步，都算数`,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      showToast('分享未完成，可改用「保存海报」');
    } finally {
      setBusy(null);
    }
  }

  const disabled = !painted || busy !== null;

  return (
    <Sheet
      onClose={onClose}
      title="运动海报"
      subtitle="把这一路的每一步，变成一张值得分享的成绩单"
      className="poster-sheet"
      footer={
        <div className="poster-foot-actions">
          {canShare ? (
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleSave}
                disabled={disabled}
              >
                {busy === 'save' ? (
                  <LoaderCircle size={17} className="spin" />
                ) : (
                  <Download size={17} />
                )}
                {busy === 'save' ? '保存中…' : '保存海报'}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleShare}
                disabled={disabled}
              >
                {busy === 'share' ? (
                  <LoaderCircle size={17} className="spin" />
                ) : (
                  <Share2 size={17} />
                )}
                {busy === 'share' ? '正在分享…' : '分享海报'}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={handleSave}
              disabled={disabled}
            >
              {busy === 'save' ? (
                <LoaderCircle size={17} className="spin" />
              ) : (
                <ImageDown size={17} />
              )}
              {busy === 'save' ? '保存中…' : '保存海报'}
            </button>
          )}
        </div>
      }
    >
      <div className="poster-form">
        <div className={`poster-preview${painted ? ' is-ready' : ''}`}>
          <canvas ref={canvasRef} className="poster-canvas" role="img" aria-label="运动海报预览" />
          {!painted ? (
            <div className="poster-loading" aria-hidden="true">
              <LoaderCircle size={22} className="spin" />
              <span>正在绘制海报…</span>
            </div>
          ) : null}
        </div>
        <p className="poster-hint">
          海报包含累计数据、运动 PB、项目分布与近 {model.heatmapWeeks} 周热力图，可保存为 1080×1440
          高清图片分享到社交平台。
        </p>
        <button type="button" className="poster-backup" onClick={onExportJSON}>
          <Download size={15} />
          导出 JSON 数据备份（用于导入恢复）
        </button>
      </div>
    </Sheet>
  );
}
