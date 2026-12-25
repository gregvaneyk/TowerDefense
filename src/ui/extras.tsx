import { ChevronRight, Gauge, Sparkles, X } from 'lucide-react';

export interface SpeedControlsProps {
  speed: 1 | 2 | 3;
  onChange: (speed: 1 | 2 | 3) => void;
  paused: boolean;
  onTogglePause: () => void;
  disabled?: boolean;
}

/** Compact game-speed selector for the command deck. Pause lives in the TopBar. */
export function SpeedControls({ speed, onChange, disabled = false }: SpeedControlsProps) {
  return (
    <div className="ff-speed" role="group" aria-label="Game speed">
      <span className="ff-speed__icon" aria-hidden="true">
        <Gauge size={14} strokeWidth={1.8} />
      </span>
      <span className="ff-speed__label">Tempo</span>
      <div className="ff-speed__track">
        {([1, 2, 3] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={`ff-speed__btn ${speed === value ? 'is-active' : ''}`}
            aria-pressed={speed === value}
            aria-label={`${value} times speed`}
            disabled={disabled}
            onClick={() => onChange(value)}
          >
            {value === 1 ? '1×' : value === 2 ? '2×' : '3×'}
          </button>
        ))}
      </div>
    </div>
  );
}

const COACH_STEPS = [
  'Choose a blueprint from the Forge — each tower family answers a different threat.',
  'Click open ground beside the road to raise it. Right-click cancels placement.',
  'Ready. Call the first wave from the watch report — or let the countdown run.',
  'Select any tower to inspect it, upgrade it, or change which foe it targets first.',
];

export interface CoachCardProps {
  step: number;
  onDismiss: () => void;
}

/** First-run, non-blocking onboarding card shown over the board. */
export function CoachCard({ step, onDismiss }: CoachCardProps) {
  const index = Math.max(0, Math.min(COACH_STEPS.length - 1, step));
  return (
    <aside className="ff-coach" aria-label="First watch guidance">
      <div className="ff-coach__crest" aria-hidden="true">
        <Sparkles size={16} strokeWidth={1.7} />
      </div>
      <div className="ff-coach__body">
        <div className="ff-coach__eyebrow">
          <span>The First Watch</span>
          <span className="ff-coach__count">
            {index + 1} / {COACH_STEPS.length}
          </span>
        </div>
        <p className="ff-coach__text">{COACH_STEPS[index]}</p>
        <div className="ff-coach__foot">
          <div className="ff-coach__dots" aria-hidden="true">
            {COACH_STEPS.map((_, i) => (
              <span key={i} className={i === index ? 'is-current' : i < index ? 'is-done' : ''} />
            ))}
          </div>
          <button type="button" className="ff-coach__dismiss" onClick={onDismiss}>
            Dismiss <ChevronRight size={13} strokeWidth={2} />
          </button>
        </div>
      </div>
      <button type="button" className="ff-coach__x" onClick={onDismiss} aria-label="Dismiss guidance">
        <X size={14} />
      </button>
    </aside>
  );
}

export interface DeckHintProps {
  text: string;
  tone?: 'normal' | 'danger';
}

/** Short status line for the command deck (e.g. hotkey reminders, boss warnings). */
export function DeckHint({ text, tone = 'normal' }: DeckHintProps) {
  return (
    <div className={`ff-deck-hint ${tone === 'danger' ? 'is-danger' : ''}`}>
      <span className="ff-deck-hint__dot" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}
