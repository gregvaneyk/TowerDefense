import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Download, X } from 'lucide-react';
import type { BackupSummary, FrostfallBackup } from '../state/backup';

export interface ImportConfirmDialogProps {
  backup: FrostfallBackup;
  summary: BackupSummary;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Explicit confirmation before an imported backup replaces local data. Shows exactly what
 * the file contains and what will happen to the current data; Cancel is focused by default.
 */
export function ImportConfirmDialog({ backup, summary, onConfirm, onCancel }: ImportConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }
      if (event.key === 'Tab') {
        const focusables = dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])');
        if (!focusables || focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onCancel]);

  const exported = new Date(backup.exportedAt);
  const exportedLabel = Number.isNaN(exported.getTime()) ? 'unknown date' : exported.toLocaleString();

  return createPortal(
    <div className="ff-import-backdrop" role="presentation" onMouseDown={onCancel}>
      <div
        ref={dialogRef}
        className="ff-import-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ff-import-title"
        aria-describedby="ff-import-desc"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <span className="ff-import-icon" aria-hidden="true">
          <Download size={22} strokeWidth={1.8} />
        </span>
        <p className="ff-import-eyebrow">Restore from backup</p>
        <h2 id="ff-import-title" className="ff-import-title">
          Replace your local data?
        </h2>
        <p id="ff-import-desc" className="ff-import-lede">
          This file is a valid Frostfall backup from <strong>{exportedLabel}</strong>. Importing will replace your
          current campaign records, settings and saved vigil on this device.
        </p>
        <dl className="ff-import-facts">
          <div>
            <dt>Passes held</dt>
            <dd>
              {summary.mapsHeld} / {summary.mapsTotal}
              {summary.heldLabels.length > 0 ? <small>{summary.heldLabels.join(' · ')}</small> : null}
            </dd>
          </div>
          <div>
            <dt>Highest score</dt>
            <dd>{summary.bestScore > 0 ? summary.bestScore.toLocaleString('en-US') : '—'}</dd>
          </div>
          <div>
            <dt>Endless best</dt>
            <dd>{summary.endlessBest > 0 ? `Wave ${summary.endlessBest}` : '—'}</dd>
          </div>
          <div>
            <dt>Saved vigil</dt>
            <dd>{summary.savedRunLabel ?? 'None in this backup'}</dd>
          </div>
        </dl>
        <p className="ff-import-safe">
          <AlertTriangle size={13} aria-hidden="true" /> Before replacing anything, an automatic copy of your current
          local data is kept on this device. You can cancel now and nothing will change.
        </p>
        <div className="ff-import-actions">
          <button ref={cancelRef} type="button" className="ff-import-btn ff-import-btn--ghost" onClick={onCancel}>
            Cancel — keep my data
          </button>
          <button type="button" className="ff-import-btn ff-import-btn--confirm" onClick={onConfirm}>
            Replace my data with this backup
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export interface ImportSuccessBannerProps {
  message: string;
  onDismiss: () => void;
}

/** Small success notice shown after a confirmed import reloads the app. */
export function ImportSuccessBanner({ message, onDismiss }: ImportSuccessBannerProps) {
  return createPortal(
    <div className="ff-import-success" role="status" aria-live="polite">
      <span className="ff-import-success__icon" aria-hidden="true">
        <CheckCircle2 size={18} />
      </span>
      <span className="ff-import-success__text">{message}</span>
      <button type="button" className="ff-import-success__close" onClick={onDismiss} aria-label="Dismiss import notice">
        <X size={15} />
      </button>
    </div>,
    document.body,
  );
}
