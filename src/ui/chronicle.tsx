import type { GameState } from '../game/types';

const ACTS = [
  { numeral: 'I', name: 'The First Chill', from: 1, to: 5, boss: 'The Gravewarden' },
  { numeral: 'II', name: 'The Long Dark', from: 6, to: 10, boss: 'The Bone Tyrant' },
  { numeral: 'III', name: 'The Hollow Crown', from: 11, to: 15, boss: 'The Pale Matriarch' },
  { numeral: 'IV', name: 'The Last Light', from: 16, to: 20, boss: 'The Hollow King' },
];

const BOSS_WAVES = new Set([5, 10, 15, 20]);

export interface NightChronicleProps {
  state: GameState;
}

/**
 * A calm campaign rail beneath the board: shows where the current wave sits in
 * the twenty-night story, with a diamond for each of the four boss nights.
 */
export function NightChronicle({ state }: NightChronicleProps) {
  const endless = state.endless || state.wave > 20;
  const cleared = Math.min(20, state.stats.wavesCleared);
  const current = Math.min(20, Math.max(1, state.wave));
  const act = ACTS[Math.min(3, Math.floor((current - 1) / 5))];
  const isVictory = state.phase === 'victory';
  const isDefeat = state.phase === 'defeat';

  const title = endless ? 'The Night Without End' : isVictory ? 'The Long Night Is Broken' : `Act ${act.numeral} · ${act.name}`;
  const sub = endless
    ? `Night ${state.wave} of the endless vigil`
    : isVictory
      ? 'Dawn breaks over the pass. The gate is held.'
      : isDefeat
        ? 'The watch is broken — but the North remembers.'
        : `Next: ${act.boss} keeps the ${['first', 'second', 'third', 'last'][ACTS.indexOf(act)]} gate.`;

  return (
    <section className={`ff-chronicle ${endless ? 'is-endless' : ''}`} aria-label="The Long Night — campaign progress">
      <header className="ff-chronicle__head">
        <div className="ff-chronicle__heading">
          <span className="ff-chronicle__eyebrow">
            <span className="ff-chronicle__mark" aria-hidden="true" />
            The Long Night
          </span>
          <h2 className="ff-chronicle__title">{title}</h2>
        </div>
        <div className="ff-chronicle__status">
          <span className="ff-chronicle__sub">{sub}</span>
          <span className="ff-chronicle__badge numeric">
            {endless ? 'Endless' : `${Math.min(20, cleared)} / 20 held`}
          </span>
        </div>
      </header>
      <div
        className="ff-chronicle__rail"
        role="img"
        aria-label={endless ? `Endless night, wave ${state.wave}` : `${cleared} of 20 waves cleared, currently wave ${current}`}
      >
        {Array.from({ length: 20 }, (_, index) => {
          const wave = index + 1;
          const isBoss = BOSS_WAVES.has(wave);
          const done = endless ? true : wave <= cleared;
          const isCurrent = endless ? wave === 20 : wave === current && !isVictory;
          const failed = isCurrent && isDefeat;
          return (
            <span
              key={wave}
              className={[
                'ff-chronicle__pip',
                isBoss ? 'is-boss' : '',
                done ? 'is-done' : '',
                isCurrent ? 'is-current' : '',
                failed ? 'is-failed' : '',
                wave === 1 ? 'is-first' : '',
                wave === 20 ? 'is-last' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            />
          );
        })}
      </div>
      <footer className="ff-chronicle__acts" aria-hidden="true">
        {ACTS.map((entry) => (
          <span key={entry.numeral} className={!endless && entry.numeral === act.numeral ? 'is-active' : ''}>
            <b>{entry.numeral}</b> {entry.name}
          </span>
        ))}
      </footer>
    </section>
  );
}
