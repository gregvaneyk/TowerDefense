import { AlertTriangle, Download, X } from 'lucide-react';
import type { RecoveryKind, RecoveryNotice } from '../state/storage';
import { getRecoveryBackup } from '../state/storage';

const LABELS: Record<RecoveryKind, string> = {
  run: 'Saved vigil',
  progress: 'Campaign records',
  settings: 'Settings',
};

function downloadRecovery(notices: RecoveryNotice[]): void {
  const entries = notices
    .map((notice) => {
      const raw = getRecoveryBackup(notice.kind);
      return raw === null
        ? null
        : {
            kind: notice.kind,
            label: LABELS[notice.kind],
            summary: notice.summary,
            issues: notice.issues,
            raw,
            backupKey: notice.backupKey,
          };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  if (entries.length === 0) return;
  const payload = {
    format: 'frostfall-recovery',
    version: 1,
    exportedAt: new Date().toISOString(),
    note: 'Original unreadable Frostfall data preserved before any overwrite. The raw strings are kept verbatim.',
    entries,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `frostfall-recovery-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export interface RecoveryBannerProps {
  notices: RecoveryNotice[];
  onDismiss: () => void;
}

/**
 * Human-readable feedback when local data could not be read. The original raw payload is
 * preserved (never deleted) and can be downloaded as a recovery file. The game continues
 * with safe defaults so a corrupt save can never trap the player at a broken screen.
 */
export function RecoveryBanner({ notices, onDismiss }: RecoveryBannerProps) {
  if (notices.length === 0) return null;
  return (
    <div className="ff-recovery" role="alert" aria-live="assertive" aria-label="Saved data recovery notice">
      <span className="ff-recovery__icon" aria-hidden="true">
        <AlertTriangle size={20} strokeWidth={1.8} />
      </span>
      <div className="ff-recovery__body">
        <strong className="ff-recovery__title">Some saved data could not be read safely</strong>
        <ul className="ff-recovery__list">
          {notices.map((notice) => (
            <li key={notice.kind}>
              <b>{LABELS[notice.kind]}:</b> {notice.summary}. The original was preserved as a recovery backup — nothing
              was deleted.
            </li>
          ))}
        </ul>
        <p className="ff-recovery__hint">
          You can keep playing with safe defaults or download the preserved raw data for inspection.
        </p>
      </div>
      <div className="ff-recovery__actions">
        <button type="button" className="ff-recovery__btn" onClick={() => downloadRecovery(notices)}>
          <Download size={13} aria-hidden="true" /> Download recovery
        </button>
        <button type="button" className="ff-recovery__close" onClick={onDismiss} aria-label="Dismiss recovery notice">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
