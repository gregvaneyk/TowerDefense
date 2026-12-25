import { AlertTriangle, X } from 'lucide-react';

export interface ResetConfirmDialogProps {
  onCancel: () => void;
  onConfirm: () => void;
}

/** Destructive confirmation for wiping campaign progress and any saved vigil. */
export function ResetConfirmDialog({ onCancel, onConfirm }: ResetConfirmDialogProps) {
  return (
    <div className="ff-confirm-backdrop" role="presentation" onMouseDown={onCancel}>
      <div
        className="ff-confirm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ff-confirm-title"
        aria-describedby="ff-confirm-desc"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button type="button" className="ff-confirm__x" onClick={onCancel} aria-label="Cancel reset">
          <X size={16} />
        </button>
        <div className="ff-confirm__sigil" aria-hidden="true">
          <AlertTriangle size={22} strokeWidth={1.7} />
        </div>
        <p className="ff-confirm__eyebrow">The chronicle burns</p>
        <h2 id="ff-confirm-title" className="ff-confirm__title">
          Erase all progress?
        </h2>
        <p id="ff-confirm-desc" className="ff-confirm__text">
          Every cleared vigil, best score, Endless record, and saved run will be lost. Your settings will remain. This
          cannot be undone.
        </p>
        <div className="ff-confirm__actions">
          <button type="button" className="ff-confirm__btn ff-confirm__btn--ghost" onClick={onCancel}>
            Keep the chronicle
          </button>
          <button type="button" className="ff-confirm__btn ff-confirm__btn--danger" onClick={onConfirm}>
            Erase everything
          </button>
        </div>
      </div>
    </div>
  );
}
