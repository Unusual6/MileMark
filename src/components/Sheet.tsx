import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CircleAlert, X } from 'lucide-react';

interface SheetProps {
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/** 移动端底部抽屉（Portal 到 body） */
export function Sheet({ onClose, title, subtitle, children, footer, className = '' }: SheetProps) {
  useEffect(() => {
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
  }, [onClose]);

  return createPortal(
    <div className="sheet-layer" role="dialog" aria-modal="true">
      <div className="sheet-backdrop" onClick={onClose} />
      <div className={`sheet ${className}`}>
        <div className="sheet-grab" aria-hidden="true" />
        {title ? (
          <header className="sheet-head">
            <div className="sheet-head-text">
              <h2 className="sheet-title">{title}</h2>
              {subtitle ? <p className="sheet-subtitle">{subtitle}</p> : null}
            </div>
            <button type="button" className="icon-btn sheet-close" onClick={onClose} aria-label="关闭">
              <X size={20} />
            </button>
          </header>
        ) : null}
        <div className="sheet-body">{children}</div>
        {footer ? <footer className="sheet-foot">{footer}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export function ConfirmDialog({
  options,
  onClose,
}: {
  options: ConfirmOptions | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!options) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [options, onClose]);

  if (!options) return null;
  const { title, message, confirmText = '确认', cancelText = '取消', danger = false, onConfirm } = options;

  return createPortal(
    <div className="dialog-layer" role="alertdialog" aria-modal="true">
      <div className="dialog-backdrop" onClick={onClose} />
      <div className="dialog">
        <div className={`dialog-icon ${danger ? 'is-danger' : ''}`}>
          <CircleAlert size={24} />
        </div>
        <h3 className="dialog-title">{title}</h3>
        {message ? <p className="dialog-message">{message}</p> : null}
        <div className="dialog-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {cancelText}
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return createPortal(
    <div className="toast" role="status">
      <span className="toast-dot" aria-hidden="true" />
      <span>{message}</span>
    </div>,
    document.body,
  );
}
