/**
 * Frostfall — Field Manual content.
 *
 * Six chapters, all generated from the live game data (TOWERS / ENEMIES /
 * ABILITIES / MAPS / DIFFICULTIES) so the manual can never drift from balance.
 * Rendered inside ManualModal's scrollable tab panel.
 */
import type { CSSProperties, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Clock,
  Coins,
  Crosshair,
  Crown,
  Flag,
  Heart,
  Info,
  Keyboard,
  Lock,
  MapPin,
  MoonStar,
  Shield,
  Skull,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Target,
  Trophy,
} from 'lucide-react';
import {
  ABILITIES,
  ABILITY_ORDER,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  ENEMIES,
  ENEMY_ORDER,
  MAPS,
  MAP_ORDER,
  TOWERS,
  TOWER_ORDER,
} from '../game/data';
import type { AbilityId, EnemyDef, EnemyType, MasteryId, TowerType } from '../game/types';
import { AbilityGlyph, EnemyGlyph, TowerGlyph } from './menu-art';

export type ManualTabId = 'basics' | 'controls' | 'towers' | 'bestiary' | 'abilities' | 'progression';

export interface ManualTabDef {
  id: ManualTabId;
  label: string;
  blurb: string;
  kicker: string;
  icon: LucideIcon;
}

export const MANUAL_TABS: ManualTabDef[] = [
  { id: 'basics', label: 'The Watch', blurb: 'How a vigil is kept', kicker: 'Chapter I', icon: Shield },
  { id: 'controls', label: 'Controls & Hotkeys', blurb: 'Mouse, keys and focus', kicker: 'Chapter II', icon: Keyboard },
  { id: 'towers', label: 'Towers', blurb: 'Six families · two masteries', kicker: 'Chapter III', icon: Swords },
  { id: 'bestiary', label: 'Enemies & Bosses', blurb: 'Ten foes, four crowns', kicker: 'Chapter IV', icon: Skull },
  { id: 'abilities', label: 'Abilities', blurb: 'Three powers of the North', kicker: 'Chapter V', icon: Sparkles },
  { id: 'progression', label: 'Progression', blurb: 'Passes, trials and records', kicker: 'Chapter VI', icon: Trophy },
];

export interface ManualContentProps {
  tab: ManualTabId;
  wave?: number;
  onOpenSettings?: () => void;
}

function ChapterHead({ chapter, title, lede }: { chapter: string; title: string; lede: string }) {
  return (
    <header className="ff-manual-hero">
      <p className="ff-manual-eyebrow">{chapter}</p>
      <h3 className="ff-manual-heading">{title}</h3>
      <p className="ff-manual-lede">{lede}</p>
    </header>
  );
}

/* ── Chapter I — The Watch ─────────────────────────────────────────────── */

function BasicsChapter({ onOpenSettings }: { onOpenSettings?: () => void }) {
  return (
    <>
      <ChapterHead
        chapter="Chapter I · The Watch"
        title="The Watch"
        lede="For twenty nights the dead have walked the northern road. You are the last warden of the Bastion — build, bewitch and burn until dawn."
      />

      <div className="ff-manual-callout">
        <span className="ff-manual-callout-icon" aria-hidden="true">
          <Flag size={18} />
        </span>
        <div>
          <strong>Your oath</strong>
          <p>
            Hold all <b>20 waves</b> with at least one life remaining. If your lives fall to zero, the pass is lost. Win,
            and the Endless night opens beyond the final gate.
          </p>
        </div>
      </div>

      <section className="ff-manual-section">
        <h4 className="ff-manual-section-title">The rhythm of a wave</h4>
        <ol className="ff-manual-steps">
          <li className="ff-manual-step">
            <span className="ff-manual-step-no" aria-hidden="true">
              01
            </span>
            <div>
              <strong>Prepare</strong>
              <p>
                Spend gold on towers beside the bends. You get <b>30 seconds</b> before the first wave and{' '}
                <b>12 seconds</b> between waves.
              </p>
            </div>
          </li>
          <li className="ff-manual-step">
            <span className="ff-manual-step-no" aria-hidden="true">
              02
            </span>
            <div>
              <strong>Call the wave</strong>
              <p>
                When your watch is ready, call the next wave with <kbd>Space</kbd> or <kbd>N</kbd>. Calling early pays a
                bonus in gold equal to the seconds left on the timer.
              </p>
            </div>
          </li>
          <li className="ff-manual-step">
            <span className="ff-manual-step-no" aria-hidden="true">
              03
            </span>
            <div>
              <strong>Hold the line</strong>
              <p>
                Kills pay bounties. Every foe that reaches the gate costs its <b>leak</b> value in lives — heavy foes and
                bosses can cost several. Clearing a wave fills your purse again.
              </p>
            </div>
          </li>
          <li className="ff-manual-step">
            <span className="ff-manual-step-no" aria-hidden="true">
              04
            </span>
            <div>
              <strong>Rebuild and deepen</strong>
              <p>
                Between waves, upgrade towers, change their targeting or sell what no longer earns its place for{' '}
                <b>70%</b> of what you spent.
              </p>
            </div>
          </li>
        </ol>
      </section>

      <section className="ff-manual-section">
        <h4 className="ff-manual-section-title">The rules of the road</h4>
        <div className="ff-manual-grid ff-manual-grid--2">
          <article className="ff-manual-card">
            <span className="ff-manual-card-icon" aria-hidden="true">
              <Coins size={17} />
            </span>
            <h5>Gold</h5>
            <p>Bounties, wave-clear purses and early-call bonuses fill your purse. Building, upgrading and mastering cost gold.</p>
          </article>
          <article className="ff-manual-card">
            <span className="ff-manual-card-icon" aria-hidden="true">
              <Heart size={17} />
            </span>
            <h5>Lives</h5>
            <p>Lives are the Bastion&apos;s last warmth. Each leak takes its toll; at zero, the vigil ends at once.</p>
          </article>
          <article className="ff-manual-card">
            <span className="ff-manual-card-icon" aria-hidden="true">
              <Shield size={17} />
            </span>
            <h5>Armor &amp; ward</h5>
            <p>Physical damage is cut by armor; magic damage is cut by ward; true damage ignores both. Read the foe before you choose the tower.</p>
          </article>
          <article className="ff-manual-card">
            <span className="ff-manual-card-icon" aria-hidden="true">
              <Swords size={17} />
            </span>
            <h5>Mastery</h5>
            <p>A level-3 tower can be raised to level 4 along one of two mastery paths — a lasting choice for that tower. Pick the path your watch needs.</p>
          </article>
          <article className="ff-manual-card">
            <span className="ff-manual-card-icon" aria-hidden="true">
              <Sparkles size={17} />
            </span>
            <h5>Lamps do not stack</h5>
            <p>Only the strongest Runeward aura covers a tower. One well-placed Runeward outshines three overlapping ones.</p>
          </article>
          <article className="ff-manual-card">
            <span className="ff-manual-card-icon" aria-hidden="true">
              <Target size={17} />
            </span>
            <h5>Targeting</h5>
            <p>Every attacking tower can hunt First, Last, Strongest or Nearest. Switch targets when fast foes slip past your heaviest hitters.</p>
          </article>
        </div>
      </section>

      <section className="ff-manual-section">
        <h4 className="ff-manual-section-title">First watch — five habits</h4>
        <ul className="ff-manual-tips">
          <li>Build where the road bends back on itself; one tower can cover two stretches.</li>
          <li>Mix schools. Armor and ward both show up early; a balanced watch has answers for both.</li>
          <li>Slows buy time. Frost and Timeglass let your heaviest towers land their full damage.</li>
          <li>Kill the Grave Acolytes first — the pack they mend will outlast your patience.</li>
          <li>Do not hoard abilities. A boss wave is a poor moment to learn their cooldowns.</li>
        </ul>
      </section>

      <section className="ff-manual-section ff-manual-access">
        <h4 className="ff-manual-section-title">Comfort &amp; access</h4>
        <div className="ff-manual-access-row">
          <span className="ff-manual-card-icon" aria-hidden="true">
            <Info size={17} />
          </span>
          <p>
            Frostfall is built to be played your way. Volume sliders, mute, reduced motion, damage numbers and screen-shake
            toggles live in Settings. Every menu and modal can be driven by keyboard, focus is always visible, and colour
            never carries meaning on its own — every state has a label or a glyph.
          </p>
        </div>
        {onOpenSettings ? (
          <button type="button" className="ff-manual-inline-btn" onClick={onOpenSettings}>
            <SlidersHorizontal size={15} aria-hidden="true" /> Open sound &amp; comfort settings
          </button>
        ) : null}
      </section>
    </>
  );
}

/* ── Chapter II — Controls & Hotkeys ───────────────────────────────────── */

function KeyRow({ keys, children }: { keys: string[]; children: ReactNode }) {
  return (
    <div className="ff-manual-keyrow">
      <dt>
        {keys.map((key) => (
          <kbd key={key}>{key}</kbd>
        ))}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

function ControlsChapter() {
  return (
    <>
      <ChapterHead
        chapter="Chapter II · Controls & Hotkeys"
        title="Controls & Hotkeys"
        lede="Every action can be taken with a mouse. The keys below are for wardens who prefer to keep their eyes on the road."
      />

      <div className="ff-manual-keygrid">
        <section className="ff-manual-keygroup">
          <h4 className="ff-manual-section-title">
            <Crosshair size={15} aria-hidden="true" /> On the battlefield
          </h4>
          <dl className="ff-manual-keylist">
            <KeyRow keys={['Left click']}>Select a tower · place the chosen blueprint · mark a ground target for an ability.</KeyRow>
            <KeyRow keys={['Right click']}>Cancel placement or aiming, or clear the current selection.</KeyRow>
            <KeyRow keys={['1', '2', '3', '4', '5', '6']}>Choose a tower blueprint from the shop, in shop order.</KeyRow>
            <KeyRow keys={['Q', 'W', 'E']}>
              Frost Nova, Starfall and Rally the North. Targeted abilities ask for a place on the ground; Rally needs no
              target.
            </KeyRow>
            <KeyRow keys={['Space', 'N']}>Call the next wave during preparation. Calling early pays a bonus.</KeyRow>
            <KeyRow keys={['P']}>Pause or resume the vigil.</KeyRow>
            <KeyRow keys={['Esc']}>Cancel aiming, placement or selection. When nothing is active, it pauses the game.</KeyRow>
            <KeyRow keys={['M']}>Mute or unmute all sound.</KeyRow>
          </dl>
        </section>

        <section className="ff-manual-keygroup">
          <h4 className="ff-manual-section-title">
            <Keyboard size={15} aria-hidden="true" /> Menus, modals &amp; focus
          </h4>
          <dl className="ff-manual-keylist">
            <KeyRow keys={['Tab', 'Shift + Tab']}>Move focus forward or back through every control on the screen.</KeyRow>
            <KeyRow keys={['Enter', 'Space']}>Activate the focused button or switch.</KeyRow>
            <KeyRow keys={['←', '→']}>Switch chapters in the Field Manual, or choose a trial on the campaign map.</KeyRow>
            <KeyRow keys={['↑', '↓']}>Move between trials on the campaign map and chapters in the manual sidebar.</KeyRow>
            <KeyRow keys={['Esc']}>Close a manual or settings panel; cancel a confirmation; return to the title from the campaign map.</KeyRow>
          </dl>
          <div className="ff-manual-note">
            <Info size={15} aria-hidden="true" />
            <p>
              Focused controls always show a frost-blue ring. The manual, settings, pause and results panels keep keyboard
              focus inside them until they close, then hand it back to the button that opened them.
            </p>
          </div>
        </section>
      </div>

      <div className="ff-manual-callout">
        <span className="ff-manual-callout-icon" aria-hidden="true">
          <Info size={18} />
        </span>
        <div>
          <strong>Mouse-first, never mouse-only</strong>
          <p>
            If a key does not feel natural, click the matching control instead. Nothing in Frostfall is bound to a key
            alone.
          </p>
        </div>
      </div>
    </>
  );
}

/* ── Chapter III — Towers ──────────────────────────────────────────────── */

function schoolLabel(type: TowerType): string {
  if (type === 'ward') return 'Support';
  return TOWERS[type].levels[0].school === 'physical' ? 'Physical' : 'Magic';
}

function TowersChapter() {
  return (
    <>
      <ChapterHead
        chapter="Chapter III · Towers"
        title="Towers"
        lede="Six families guard the pass. Each climbs three tiers and then forks into two masteries at the fourth. Role matters more than price tag."
      />

      <div className="ff-manual-legend" aria-label="Damage schools at a glance">
        <span className="ff-manual-legend-item ff-manual-legend-item--physical">
          <i aria-hidden="true" /> Physical — cut by armor
        </span>
        <span className="ff-manual-legend-item ff-manual-legend-item--magic">
          <i aria-hidden="true" /> Magic — cut by ward
        </span>
        <span className="ff-manual-legend-item ff-manual-legend-item--support">
          <i aria-hidden="true" /> Support — never attacks
        </span>
      </div>

      <div className="ff-manual-tower-grid">
        {TOWER_ORDER.map((type) => {
          const def = TOWERS[type];
          const base = def.levels[0];
          const school = schoolLabel(type);
          const schoolKey = type === 'ward' ? 'support' : base.school;
          return (
            <article
              key={type}
              className="ff-manual-tower"
              style={{ '--ff-tower-color': def.color } as CSSProperties}
            >
              <header className="ff-manual-tower-head">
                <span className="ff-manual-tower-glyph" aria-hidden="true">
                  <TowerGlyph type={type} size={36} />
                </span>
                <div className="ff-manual-tower-title">
                  <h4>{def.name}</h4>
                  <p>
                    {def.role} <span>·</span> <span className={`ff-manual-school ff-manual-school--${schoolKey}`}>{school}</span>
                  </p>
                </div>
                <span className="ff-manual-cost" aria-label={`${base.cost} gold to build`}>
                  <Coins size={12} aria-hidden="true" />
                  {base.cost}
                </span>
              </header>

              <p className="ff-manual-tower-tagline">“{def.tagline}”</p>
              <p className="ff-manual-tower-desc">{base.description}</p>

              <dl className="ff-manual-tower-stats">
                {type === 'ward' || !base.fireRate ? (
                  <>
                    <div>
                      <dt>Ward reach</dt>
                      <dd>{base.aura?.radius ?? 0}px</dd>
                    </div>
                    <div>
                      <dt>Empower</dt>
                      <dd>+{Math.round((base.aura?.damagePct ?? 0) * 100)}% dmg</dd>
                    </div>
                    <div>
                      <dt>Range</dt>
                      <dd>+{Math.round((base.aura?.rangePct ?? 0) * 100)}%</dd>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <dt>Damage</dt>
                      <dd>{base.damage}</dd>
                    </div>
                    <div>
                      <dt>Rate</dt>
                      <dd>{base.fireRate}/s</dd>
                    </div>
                    <div>
                      <dt>Range</dt>
                      <dd>{base.range}</dd>
                    </div>
                  </>
                )}
              </dl>

              <div className="ff-manual-masteries">
                <p className="ff-manual-masteries-label">
                  Mastery forks <span>· chosen at level 4</span>
                </p>
                {(['a', 'b'] as MasteryId[]).map((slot) => (
                  <div key={slot} className="ff-manual-mastery">
                    <span className="ff-manual-mastery-key" aria-hidden="true">
                      {slot.toUpperCase()}
                    </span>
                    <span>
                      <strong>{def.masteries[slot].name}</strong>
                      <em>
                        {def.masteryHints[slot]} <span>· {def.masteries[slot].cost}g</span>
                      </em>
                    </span>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>

      <div className="ff-manual-callout">
        <span className="ff-manual-callout-icon" aria-hidden="true">
          <Swords size={18} />
        </span>
        <div>
          <strong>Raising a tower</strong>
          <p>
            A tower can be raised from level 1 (the build price) through two upgrades to level 3. The next upgrade is a
            mastery: pick one of the two paths and that tower keeps it. Selling any tower returns 70% of everything
            invested in it, so a misjudged purchase is rarely a disaster.
          </p>
        </div>
      </div>
    </>
  );
}

/* ── Chapter IV — Enemies & Bosses ─────────────────────────────────────── */

function enemyTraits(def: EnemyDef): string[] {
  const traits: string[] = [];
  if (def.armor > 0) traits.push(`Armor ${Math.round(def.armor * 100)}%`);
  if (def.ward > 0) traits.push(`Ward ${Math.round(def.ward * 100)}%`);
  if (def.slowResist > 0) traits.push(`Slow resist ${Math.round(def.slowResist * 100)}%`);
  if (def.ccResist > 0) traits.push(`Freeze resist ${Math.round(def.ccResist * 100)}%`);
  if (def.healAura) traits.push(`Heals allies ${(def.healAura.healPctPerSec * 100).toFixed(1)}%/s`);
  if (def.regenPctPerSec) traits.push(`Regenerates ${(def.regenPctPerSec * 100).toFixed(1)}%/s`);
  if (def.enrageAt) traits.push(`Enrages at ${Math.round(def.enrageAt * 100)}% HP`);
  if (def.summonAt && def.summonAt.length > 0) {
    traits.push(`Summons at ${def.summonAt.map((s) => `${Math.round(s.hpPct * 100)}%`).join(' / ')} HP`);
  }
  traits.push(`Leak ${def.leak}`);
  return traits;
}

function EnemyCard({ type, boss = false }: { type: EnemyType; boss?: boolean }) {
  const def = ENEMIES[type];
  const traits = enemyTraits(def);
  return (
    <article
      className={`ff-manual-enemy${boss ? ' ff-manual-enemy--boss' : ''}`}
      style={{ '--enemy-color': def.color } as CSSProperties}
    >
      <span className="ff-manual-enemy-sigil" aria-hidden="true">
        <EnemyGlyph type={type} size={boss ? 34 : 28} />
      </span>
      <div className="ff-manual-enemy-body">
        <div className="ff-manual-enemy-head">
          <h5>{def.name}</h5>
          <span className="ff-manual-enemy-epithet">{def.epithet}</span>
          <span className="ff-manual-enemy-bounty" aria-label={`${def.bounty} gold bounty`}>
            <Coins size={11} aria-hidden="true" />
            {def.bounty}
          </span>
        </div>
        <p className="ff-manual-enemy-desc">{def.description}</p>
        <ul className="ff-manual-traits" aria-label="Notable traits">
          {traits.map((trait) => (
            <li key={trait} className="ff-manual-trait">
              {trait}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

function BestiaryChapter() {
  const regular = ENEMY_ORDER.filter((type) => !ENEMIES[type].isBoss);
  const bosses = ENEMY_ORDER.filter((type) => ENEMIES[type].isBoss);
  return (
    <>
      <ChapterHead
        chapter="Chapter IV · Enemies & Bosses"
        title="Enemies &amp; Bosses"
        lede="Know what walks the road. Every foe has a habit, a resistance and a price — read the traits, then build the watch that answers them."
      />

      <div className="ff-manual-callout">
        <span className="ff-manual-callout-icon" aria-hidden="true">
          <Info size={18} />
        </span>
        <div>
          <strong>Reading a foe</strong>
          <p>
            <b>Armor</b> blunts physical arrows; <b>ward</b> blunts magic; <b>true damage</b> ignores both. Slow and freeze
            resistance shorten control effects. A higher <b>leak</b> costs more lives if the foe reaches the gate.
          </p>
        </div>
      </div>

      <section className="ff-manual-section">
        <h4 className="ff-manual-section-title">
          <Skull size={15} aria-hidden="true" /> The walking dead
        </h4>
        <div className="ff-manual-enemy-grid">
          {regular.map((type) => (
            <EnemyCard key={type} type={type} />
          ))}
        </div>
      </section>

      <section className="ff-manual-section">
        <div className="ff-manual-boss-head">
          <div>
            <h4 className="ff-manual-section-title ff-manual-section-title--gold">
              <Crown size={16} aria-hidden="true" /> The four crowns
            </h4>
            <p className="ff-manual-section-sub">
              Bosses arrive on waves 5, 10, 15 and 20. Each carries two or more tricks — summoning, mending, enraging — and
              each is worth a fortune in bounty.
            </p>
          </div>
          <span className="ff-manual-boss-seal" aria-hidden="true">
            <Crown size={22} />
          </span>
        </div>
        <div className="ff-manual-enemy-grid ff-manual-enemy-grid--boss">
          {bosses.map((type) => (
            <EnemyCard key={type} type={type} boss />
          ))}
        </div>
      </section>
    </>
  );
}

/* ── Chapter V — Abilities ─────────────────────────────────────────────── */

const ABILITY_TACTICS: Record<AbilityId, string[]> = {
  nova: [
    'Cast it at a bend where the pack bunches up — every foe in the ring is slowed.',
    'The slow makes physical towers land more hits: Rangers and Mortars love a frozen road.',
    'Its cooldown keeps ticking during preparation, so it is ready when the wave begins.',
  ],
  starfall: [
    'True damage ignores armor and ward — a clean answer to golems, wraiths and the Hollow King.',
    'The 0.65-second delay is a warning: aim where the wave will be, not where it is.',
    'Best saved for boss escorts and the dense surges of the late waves.',
  ],
  rally: [
    'Every tower attacks 40% faster for 9 seconds — strongest when the whole watch is firing.',
    'Call it as a boss crosses your kill zone, or to break a late-wave surge.',
    'No target needed: press E and the North answers.',
  ],
};

function AbilitiesChapter({ wave }: { wave?: number }) {
  return (
    <>
      <ChapterHead
        chapter="Chapter V · Abilities"
        title="Abilities"
        lede="The North answers those who call. Three powers can turn a breaking wave — each with its own cooldown and its own moment."
      />

      <div className="ff-manual-ability-grid">
        {ABILITY_ORDER.map((id) => {
          const ability = ABILITIES[id];
          const tactics = ABILITY_TACTICS[id];
          const hasWave = typeof wave === 'number' && wave > 0;
          const atWave = hasWave && typeof ability.baseDamage === 'number'
            ? Math.round(ability.baseDamage + (ability.damagePerWave ?? 0) * (wave as number))
            : null;
          return (
            <article
              key={id}
              className="ff-manual-ability"
              style={{ '--ff-ability-color': ability.color } as CSSProperties}
            >
              <header className="ff-manual-ability-head">
                <span className="ff-manual-ability-glyph" aria-hidden="true">
                  <AbilityGlyph id={id} size={38} />
                </span>
                <div className="ff-manual-ability-title">
                  <h4>{ability.name}</h4>
                  <p>{ability.target === 'point' ? 'Targeted at the ground' : 'Instant · no target'}</p>
                </div>
                <span className="ff-manual-keycap" aria-label={`Hotkey ${ability.key}`}>
                  {ability.key}
                </span>
              </header>

              <p className="ff-manual-ability-desc">{ability.description}</p>

              <dl className="ff-manual-ability-numbers">
                <div>
                  <dt>
                    <Clock size={12} aria-hidden="true" /> Cooldown
                  </dt>
                  <dd>{ability.cooldown}s</dd>
                </div>
                {ability.radius ? (
                  <div>
                    <dt>Radius</dt>
                    <dd>{ability.radius}px</dd>
                  </div>
                ) : null}
                {id === 'nova' ? (
                  <>
                    <div>
                      <dt>Damage</dt>
                      <dd>
                        {ability.baseDamage} + {ability.damagePerWave} × wave
                      </dd>
                    </div>
                    <div>
                      <dt>Slow</dt>
                      <dd>
                        {Math.round((ability.slowPct ?? 0) * 100)}% · {ability.slowDuration}s
                      </dd>
                    </div>
                  </>
                ) : null}
                {id === 'starfall' ? (
                  <>
                    <div>
                      <dt>True damage</dt>
                      <dd>
                        {ability.baseDamage} + {ability.damagePerWave} × wave
                      </dd>
                    </div>
                    <div>
                      <dt>Falls after</dt>
                      <dd>{ability.delay}s</dd>
                    </div>
                  </>
                ) : null}
                {id === 'rally' ? (
                  <>
                    <div>
                      <dt>Attack speed</dt>
                      <dd>+{Math.round((ability.hastePct ?? 0) * 100)}%</dd>
                    </div>
                    <div>
                      <dt>Duration</dt>
                      <dd>{ability.hasteDuration}s</dd>
                    </div>
                  </>
                ) : null}
              </dl>

              {hasWave ? (
                <p className="ff-manual-ability-wave">
                  <Sparkles size={13} aria-hidden="true" />
                  {atWave !== null ? (
                    <>
                      At wave {wave}: deals <strong>{atWave}</strong> {id === 'starfall' ? 'true' : 'magic'} damage.
                    </>
                  ) : (
                    <>At wave {wave}: this power grows with every wave.</>
                  )}
                </p>
              ) : (
                <p className="ff-manual-ability-wave ff-manual-ability-wave--muted">
                  <Sparkles size={13} aria-hidden="true" /> Damage scales with the wave number.
                </p>
              )}

              <ul className="ff-manual-tactics">
                {tactics.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>

      <div className="ff-manual-callout">
        <span className="ff-manual-callout-icon" aria-hidden="true">
          <Target size={18} />
        </span>
        <div>
          <strong>Aiming a targeted ability</strong>
          <p>
            Press <kbd>Q</kbd> or <kbd>W</kbd>, then left-click the battlefield to choose where the power lands. Right-click
            or <kbd>Esc</kbd> cancels without spending the cooldown. Abilities can be cast during preparation as well as
            mid-wave.
          </p>
        </div>
      </div>
    </>
  );
}

/* ── Chapter VI — Progression ──────────────────────────────────────────── */

function ProgressionChapter() {
  return (
    <>
      <ChapterHead
        chapter="Chapter VI · Progression"
        title="Progression"
        lede="A chain of passes through the long night — twenty waves apiece, three trials each, and an endless road beyond. Every clear opens the next gate."
      />

      <section className="ff-manual-section">
        <h4 className="ff-manual-section-title">
          <MapPin size={15} aria-hidden="true" /> The passes
        </h4>
        <ol className="ff-manual-maplist">
          {MAP_ORDER.map((id) => {
            const map = MAPS[id];
            const prev = map.unlockAfter ? MAPS[map.unlockAfter] : null;
            return (
              <li key={id} className="ff-manual-maprow">
                <span className="ff-manual-mapnumeral" aria-hidden="true">
                  {map.numeral}
                </span>
                <div className="ff-manual-mapinfo">
                  <div className="ff-manual-maprow-head">
                    <h5>{map.name}</h5>
                    <span className="ff-manual-mapribbon">{map.difficultyLabel}</span>
                  </div>
                  <p className="ff-manual-map-sub">{map.subtitle}</p>
                  <p className="ff-manual-map-desc">{map.description}</p>
                </div>
                <span className="ff-manual-mapstatus">
                  {prev ? (
                    <>
                      <Lock size={12} aria-hidden="true" /> Clear {prev.name} on any trial
                    </>
                  ) : (
                    <>
                      <Sparkles size={12} aria-hidden="true" /> Open from the first night
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="ff-manual-section">
        <h4 className="ff-manual-section-title">
          <Swords size={15} aria-hidden="true" /> The three trials
        </h4>
        <div className="ff-manual-diffgrid">
          {DIFFICULTY_ORDER.map((id) => {
            const diff = DIFFICULTIES[id];
            return (
              <article
                key={id}
                className="ff-manual-diffcard"
                style={{ '--ff-diff-tone': diff.tone } as CSSProperties}
              >
                <header className="ff-manual-diffcard-head">
                  <span className="ff-manual-diffcard-mark" aria-hidden="true" />
                  <h5>{diff.name}</h5>
                  <span>{diff.subtitle}</span>
                </header>
                <p>{diff.description}</p>
                <dl className="ff-manual-diffcard-mults">
                  <div>
                    <dt>Foe health</dt>
                    <dd>×{diff.enemyHpMult.toFixed(2)}</dd>
                  </div>
                  <div>
                    <dt>Foe speed</dt>
                    <dd>×{diff.enemySpeedMult.toFixed(2)}</dd>
                  </div>
                  <div>
                    <dt>Starting gold</dt>
                    <dd>×{diff.goldMult.toFixed(2)}</dd>
                  </div>
                  <div>
                    <dt>Lives</dt>
                    <dd>×{diff.livesMult.toFixed(2)}</dd>
                  </div>
                  <div>
                    <dt>Score</dt>
                    <dd>×{diff.scoreMult.toFixed(2)}</dd>
                  </div>
                </dl>
              </article>
            );
          })}
        </div>
      </section>

      <section className="ff-manual-section">
        <h4 className="ff-manual-section-title">
          <Trophy size={15} aria-hidden="true" /> Records, score &amp; grades
        </h4>
        <div className="ff-manual-grid ff-manual-grid--2">
          <article className="ff-manual-card">
            <span className="ff-manual-card-icon" aria-hidden="true">
              <Trophy size={17} />
            </span>
            <h5>How score is earned</h5>
            <p>
              Kills pay <b>bounty × 5 + wave × 3</b> (bosses add 500). Each wave cleared adds <b>wave × 100</b>. Victory adds{' '}
              <b>2,000 + 100 per life kept</b>. All of it is multiplied by the trial&apos;s score factor.
            </p>
          </article>
          <article className="ff-manual-card">
            <span className="ff-manual-card-icon" aria-hidden="true">
              <Crown size={17} />
            </span>
            <h5>Mark of the Watch</h5>
            <p>
              Each finished run is graded from <b>S</b> to <b>C</b> on the results scroll. Lives kept, waves held and the
              trial you chose all count toward your mark.
            </p>
          </article>
          <article className="ff-manual-card">
            <span className="ff-manual-card-icon" aria-hidden="true">
              <MoonStar size={17} />
            </span>
            <h5>The Endless night</h5>
            <p>
              After victory, continue into Endless. Wave 21 begins at once; every wave past the twentieth grows about 14%
              tougher and the late boss patterns return. Endless records track the greatest number of waves cleared.
            </p>
          </article>
          <article className="ff-manual-card">
            <span className="ff-manual-card-icon" aria-hidden="true">
              <Lock size={17} />
            </span>
            <h5>Unlocking &amp; records</h5>
            <p>
              Clear a pass on any trial to unseal the next. Best scores are kept per trial, alongside the best wave and
              endless record. Progress is saved on this device and can be reset in Settings.
            </p>
          </article>
        </div>
      </section>

      <div className="ff-manual-callout ff-manual-callout--gold">
        <span className="ff-manual-callout-icon" aria-hidden="true">
          <Shield size={18} />
        </span>
        <div>
          <strong>The watch is yours to keep</strong>
          <p>
            A warden&apos;s first clear is rarely their finest. Revisit passes on harder trials, chase a higher mark, then
            see how long the gate holds when the night refuses to end.
          </p>
        </div>
      </div>
    </>
  );
}

/* ── Switchboard ───────────────────────────────────────────────────────── */

export function ManualContent({ tab, wave, onOpenSettings }: ManualContentProps) {
  switch (tab) {
    case 'controls':
      return <ControlsChapter />;
    case 'towers':
      return <TowersChapter />;
    case 'bestiary':
      return <BestiaryChapter />;
    case 'abilities':
      return <AbilitiesChapter wave={wave} />;
    case 'progression':
      return <ProgressionChapter />;
    case 'basics':
    default:
      return <BasicsChapter onOpenSettings={onOpenSettings} />;
  }
}
