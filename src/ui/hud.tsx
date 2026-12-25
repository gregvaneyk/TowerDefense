/**
 * Frostfall — in-game HUD pieces.
 *
 * These components are presentation-only: all game state arrives via props and
 * every action leaves through a callback. The only local state is transient UI
 * (which blueprint is being hovered/focused, or the current onboarding step).
 *
 * The lead composes/positions the pieces. See docs/HUD_NOTES.md for the full
 * integration contract.
 */
import { useId, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Compass,
  Crown,
  Crosshair,
  Eye,
  FastForward,
  Flame,
  Heart,
  HeartPulse,
  Hourglass,
  Info,
  LogOut,
  Pause,
  Play,
  Settings,
  Shield,
  Skull,
  Sparkles,
  TriangleAlert,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ABILITIES,
  ABILITY_ORDER,
  DIFFICULTIES,
  ENEMIES,
  ENEMY_ORDER,
  TOWERS,
  TOWER_ORDER,
  getTowerLevelDef,
  getWaveDef,
} from '../game/data';
import type {
  AbilityDef,
  AbilityId,
  EffectiveTowerStats,
  Enemy,
  EnemyDef,
  EnemyType,
  GameState,
  MapDef,
  MasteryId,
  TargetingMode,
  ToastTone,
  Tower,
  TowerDef,
  TowerLevelDef,
  TowerType,
  WaveDef,
} from '../game/types';
import { AbilitySigil, EnemySigil, FrostfallCrest, TowerSigil } from './sigils';
import './hud.css';

/* ------------------------------------------------------------------ */
/* Small utilities                                                     */
/* ------------------------------------------------------------------ */

type CssVars = CSSProperties & Record<`--${string}`, string | number>;

function vars(record: Record<string, string | number>): CSSProperties {
  return record as CssVars;
}

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function fmtInt(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return Math.round(n).toLocaleString('en-US');
}

function fmtRate(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return Number(n.toFixed(2)).toString();
}

function fmtPct(fraction: number, digits = 0): string {
  if (!Number.isFinite(fraction)) return '—';
  return `${Number((fraction * 100).toFixed(digits))}%`;
}

function fmtCompact(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}m`;
  if (abs >= 10_000) return `${(n / 1_000).toFixed(0)}k`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return `${Math.round(n)}`;
}

function fmtCountdown(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];

function roman(n: number): string {
  return n >= 1 && n <= 20 ? ROMAN[n] : String(n);
}

function waveNumeral(wave: number): string {
  return wave > 20 ? `Wave ${wave}` : `Wave ${roman(wave)}`;
}

function isEndlessWave(state: Pick<GameState, 'endless' | 'wave'>): boolean {
  return state.endless || state.wave > 20;
}

function isActivePhase(state: Pick<GameState, 'phase'>): boolean {
  return state.phase === 'prep' || state.phase === 'combat';
}

function displayWaveName(wave: number, def: WaveDef): string {
  return wave > 20 ? def.name.replace(/^Endless\s+—\s+/i, '') : def.name;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/* ------------------------------------------------------------------ */
/* Effective stats fallback (used when the lead does not pass `stats`)  */
/* ------------------------------------------------------------------ */

function deriveTowerStats(tower: Tower): EffectiveTowerStats {
  const def = TOWERS[tower.type];
  const lvl = getTowerLevelDef(def, tower.level, tower.mastery);
  return {
    def: lvl,
    name: lvl.name,
    damage: lvl.damage,
    fireRate: lvl.fireRate,
    range: lvl.aura ? lvl.aura.radius : lvl.range,
    school: lvl.school,
    splashRadius: lvl.splashRadius ?? 0,
    chillRadius: lvl.chillRadius ?? 0,
    chainCount: lvl.chainCount ?? 0,
    chainFalloff: lvl.chainFalloff ?? 0,
    chainRange: lvl.chainRange ?? 0,
    bonusTargets: lvl.bonusTargets ?? 0,
    bonusTargetPct: lvl.bonusTargetPct ?? 0,
    critChance: lvl.critChance ?? 0,
    critMult: lvl.critMult ?? 0,
    slowPct: lvl.slowPct ?? 0,
    slowDuration: lvl.slowDuration ?? 0,
    stunEvery: lvl.stunEvery ?? 0,
    stunDuration: lvl.stunDuration ?? 0,
    burnDps: lvl.burnDps ?? 0,
    burnDuration: lvl.burnDuration ?? 0,
    poisonDps: lvl.poisonDps ?? 0,
    poisonDuration: lvl.poisonDuration ?? 0,
    cursePct: lvl.cursePct ?? 0,
    curseDuration: lvl.curseDuration ?? 0,
    bonusVsSlowedPct: lvl.bonusVsSlowedPct ?? 0,
    bonusVsBossPct: lvl.bonusVsBossPct ?? 0,
    wardShredPct: lvl.wardShredPct ?? 0,
    wardShredDuration: lvl.wardShredDuration ?? 0,
    executePct: lvl.executePct ?? 0,
    plagueRadius: lvl.plagueRadius ?? 0,
    aura: lvl.aura ?? null,
    buffDamagePct: 0,
    buffRangePct: 0,
    buffRatePct: 0,
    rallyActive: false,
  };
}

/* ------------------------------------------------------------------ */
/* Shared game-derived descriptions                                    */
/* ------------------------------------------------------------------ */

const SCHOOL_LABEL: Record<string, string> = {
  physical: 'Physical',
  magic: 'Magic',
  true: 'True',
};

const TARGETING_OPTIONS: Array<{ mode: TargetingMode; label: string; hint: string; Icon: typeof ArrowRight }> = [
  { mode: 'first', label: 'First', hint: 'First — strike the foe furthest along the road', Icon: ArrowRight },
  { mode: 'last', label: 'Last', hint: 'Last — strike the foe closest to the gate', Icon: ArrowLeft },
  { mode: 'strong', label: 'Strongest', hint: 'Strongest — strike the foe with the most health', Icon: Crown },
  { mode: 'near', label: 'Nearest', hint: 'Nearest — strike the foe closest to this tower', Icon: Crosshair },
];

interface EffectChip {
  label: string;
  value: string;
  tone: 'frost' | 'fire' | 'violet' | 'jade' | 'gold';
}

function getEffectChips(stats: EffectiveTowerStats): EffectChip[] {
  const chips: EffectChip[] = [];
  const push = (label: string, value: string, tone: EffectChip['tone']) => chips.push({ label, value, tone });

  if (stats.critChance > 0) push('Crit', `${fmtPct(stats.critChance)} · ×${fmtRate(stats.critMult)}`, 'gold');
  if (stats.splashRadius > 0) push('Blast', `${Math.round(stats.splashRadius)} px`, 'fire');
  if (stats.chillRadius > 0) push('Chill', `${Math.round(stats.chillRadius)} px`, 'frost');
  if (stats.slowPct > 0) push('Slow', `${fmtPct(stats.slowPct)} · ${fmtRate(stats.slowDuration)}s`, 'frost');
  if (stats.chainCount > 0) push('Chain', `+${stats.chainCount} arcs · ${fmtPct(stats.chainFalloff)}`, 'frost');
  if (stats.bonusTargets > 0) push('Volley', `+${stats.bonusTargets} targets · ${fmtPct(stats.bonusTargetPct)}`, 'jade');
  if (stats.burnDps > 0) push('Burn', `${fmtRate(stats.burnDps)}/s · ${fmtRate(stats.burnDuration)}s`, 'fire');
  if (stats.poisonDps > 0) push('Poison', `${fmtRate(stats.poisonDps)}/s · ${fmtRate(stats.poisonDuration)}s`, 'violet');
  if (stats.cursePct > 0) push('Curse', `+${fmtPct(stats.cursePct)} dmg · ${fmtRate(stats.curseDuration)}s`, 'violet');
  if (stats.stunEvery > 0) push('Stun', `every ${stats.stunEvery}th · ${fmtRate(stats.stunDuration)}s`, 'frost');
  if (stats.bonusVsSlowedPct > 0) push('Shatter', `+${fmtPct(stats.bonusVsSlowedPct)} vs slowed`, 'frost');
  if (stats.bonusVsBossPct > 0) push('Bossbane', `+${fmtPct(stats.bonusVsBossPct)} vs bosses`, 'gold');
  if (stats.wardShredPct > 0) push('Ward shred', `${fmtPct(stats.wardShredPct)} · ${fmtRate(stats.wardShredDuration)}s`, 'frost');
  if (stats.executePct > 0) push('Execute', `≤ ${fmtPct(stats.executePct)} health`, 'violet');
  if (stats.plagueRadius > 0) push('Plague', `spreads ${Math.round(stats.plagueRadius)} px`, 'jade');
  if (stats.aura?.slowPct && stats.aura.slowPct > 0) push('Aura slow', fmtPct(stats.aura.slowPct), 'frost');

  return chips;
}

interface StatDelta {
  label: string;
  from: string;
  to: string;
  down: boolean;
}

function upgradeDeltas(from: TowerLevelDef, to: TowerLevelDef, limit = 5): StatDelta[] {
  const out: StatDelta[] = [];
  const add = (label: string, a: number, b: number, fmt: (n: number) => string) => {
    if (Math.abs(a - b) < 1e-9) return;
    out.push({ label, from: fmt(a), to: fmt(b), down: b < a });
  };

  if (from.aura || to.aura) {
    add('Aura', from.aura?.radius ?? 0, to.aura?.radius ?? 0, (n) => `${Math.round(n)}`);
    add('Empower', from.aura?.damagePct ?? 0, to.aura?.damagePct ?? 0, (n) => `+${fmtPct(n)}`);
    add('Reach', from.aura?.rangePct ?? 0, to.aura?.rangePct ?? 0, (n) => `+${fmtPct(n)}`);
    add('Haste', from.aura?.ratePct ?? 0, to.aura?.ratePct ?? 0, (n) => `+${fmtPct(n)}`);
    add('Slow', from.aura?.slowPct ?? 0, to.aura?.slowPct ?? 0, (n) => fmtPct(n));
    return out.slice(0, limit);
  }

  add('Damage', from.damage, to.damage, (n) => fmtInt(n));
  add('Rate', from.fireRate, to.fireRate, (n) => `${fmtRate(n)}/s`);
  add('Range', from.range, to.range, (n) => `${Math.round(n)}`);
  add('Crit', from.critChance ?? 0, to.critChance ?? 0, (n) => fmtPct(n));
  add('Blast', from.splashRadius ?? 0, to.splashRadius ?? 0, (n) => `${Math.round(n)}`);
  add('Chill', from.chillRadius ?? 0, to.chillRadius ?? 0, (n) => `${Math.round(n)}`);
  add('Slow', from.slowPct ?? 0, to.slowPct ?? 0, (n) => fmtPct(n));
  add('Chain', from.chainCount ?? 0, to.chainCount ?? 0, (n) => `+${n}`);
  add('Volley', from.bonusTargets ?? 0, to.bonusTargets ?? 0, (n) => `+${n}`);
  add('Burn', from.burnDps ?? 0, to.burnDps ?? 0, (n) => `${fmtRate(n)}/s`);
  add('Poison', from.poisonDps ?? 0, to.poisonDps ?? 0, (n) => `${fmtRate(n)}/s`);
  add('Curse', from.cursePct ?? 0, to.cursePct ?? 0, (n) => `+${fmtPct(n)}`);
  add('Bossbane', from.bonusVsBossPct ?? 0, to.bonusVsBossPct ?? 0, (n) => `+${fmtPct(n)}`);
  add('Shatter', from.bonusVsSlowedPct ?? 0, to.bonusVsSlowedPct ?? 0, (n) => `+${fmtPct(n)}`);
  add('Shred', from.wardShredPct ?? 0, to.wardShredPct ?? 0, (n) => fmtPct(n));
  add('Execute', from.executePct ?? 0, to.executePct ?? 0, (n) => fmtPct(n));
  add('Stun', from.stunEvery ?? 0, to.stunEvery ?? 0, (n) => `1 in ${n}`);
  add('Plague', from.plagueRadius ?? 0, to.plagueRadius ?? 0, (n) => `${Math.round(n)}`);
  return out.slice(0, limit);
}

function quickBlueprintStats(def: TowerDef): Array<{ label: string; value: string }> {
  const lvl = def.levels[0];
  if (lvl.aura) {
    return [
      { label: 'Aura', value: `${Math.round(lvl.aura.radius)}px` },
      { label: 'Empower', value: `+${fmtPct(lvl.aura.damagePct)}` },
      { label: 'Reach', value: `+${fmtPct(lvl.aura.rangePct)}` },
      { label: 'Haste', value: `+${fmtPct(lvl.aura.ratePct)}` },
    ];
  }
  const out = [
    { label: 'Damage', value: fmtInt(lvl.damage) },
    { label: 'Rate', value: `${fmtRate(lvl.fireRate)}/s` },
    { label: 'Range', value: `${Math.round(lvl.range)}px` },
  ];
  if (lvl.chainCount) out.push({ label: 'Chain', value: `+${lvl.chainCount}` });
  else if (lvl.splashRadius) out.push({ label: 'Blast', value: `${lvl.splashRadius}px` });
  else if (lvl.slowPct) out.push({ label: 'Slow', value: fmtPct(lvl.slowPct) });
  else if (lvl.critChance) out.push({ label: 'Crit', value: fmtPct(lvl.critChance) });
  else if (lvl.poisonDps) out.push({ label: 'Poison', value: `${lvl.poisonDps}/s` });
  return out;
}

function findLivingBoss(state: Pick<GameState, 'enemies'>): Enemy | null {
  return state.enemies.find((e) => e.alive && e.hp > 0 && ENEMIES[e.type].isBoss) ?? null;
}

interface WaveUnitSummary {
  type: EnemyType;
  count: number;
  def: EnemyDef;
}

function summarizeWave(waveDef: WaveDef): WaveUnitSummary[] {
  const counts = new Map<EnemyType, number>();
  for (const group of waveDef.groups) counts.set(group.type, (counts.get(group.type) ?? 0) + group.count);
  return Array.from(counts.entries())
    .map(([type, count]) => ({ type, count, def: ENEMIES[type] }))
    .sort((a, b) => {
      if (a.def.isBoss !== b.def.isBoss) return a.def.isBoss ? -1 : 1;
      return ENEMY_ORDER.indexOf(a.type) - ENEMY_ORDER.indexOf(b.type);
    });
}

type TraitKey = 'boss' | 'armored' | 'warded' | 'healer';

interface EnemyTrait {
  key: TraitKey;
  label: string;
  title: string;
}

function getEnemyTraits(def: EnemyDef): EnemyTrait[] {
  const traits: EnemyTrait[] = [];
  if (def.isBoss) traits.push({ key: 'boss', label: 'Boss', title: 'Boss — cannot be executed; commands the wave' });
  if (def.armor >= 0.2) {
    traits.push({ key: 'armored', label: `Armor ${fmtPct(def.armor)}`, title: `Armored — reduces physical damage by ${fmtPct(def.armor)}` });
  }
  if (def.ward >= 0.15) {
    traits.push({ key: 'warded', label: `Ward ${fmtPct(def.ward)}`, title: `Warded — reduces magic damage by ${fmtPct(def.ward)}` });
  }
  if (def.healAura) {
    traits.push({
      key: 'healer',
      label: 'Healer',
      title: `Healer — restores ${fmtPct(def.healAura.healPctPerSec, 1)} max health per second to nearby non-boss allies`,
    });
  }
  return traits;
}

function traitIcon(key: TraitKey) {
  switch (key) {
    case 'boss':
      return <Crown size={10} strokeWidth={2.1} aria-hidden="true" />;
    case 'armored':
      return <Shield size={10} strokeWidth={2.1} aria-hidden="true" />;
    case 'warded':
      return <Sparkles size={10} strokeWidth={2.1} aria-hidden="true" />;
    case 'healer':
      return <HeartPulse size={10} strokeWidth={2.1} aria-hidden="true" />;
  }
}

function summonSummary(def: EnemyDef): string {
  if (!def.summonAt || def.summonAt.length === 0) return '';
  const counts = new Map<EnemyType, number>();
  for (const s of def.summonAt) counts.set(s.enemy, (counts.get(s.enemy) ?? 0) + s.count);
  return Array.from(counts.entries())
    .map(([type, count]) => {
      const name = ENEMIES[type].name.toLowerCase();
      return `${count} ${name}${count > 1 ? 's' : ''}`;
    })
    .join(' + ');
}

function bossMechanicHints(def: EnemyDef): string[] {
  const hints: string[] = [];
  if (def.summonAt && def.summonAt.length > 0) {
    const thresholds = def.summonAt.map((s) => `${Math.round(s.hpPct * 100)}%`).join(' / ');
    hints.push(`Calls ${summonSummary(def)} at ${thresholds} health`);
  }
  if (def.enrageAt != null) {
    const speed = def.enrageSpeedPct != null ? ` (+${fmtPct(def.enrageSpeedPct)} speed)` : '';
    hints.push(`Enrages at ≤${fmtPct(def.enrageAt)} health${speed}`);
  }
  if (def.regenPctPerSec) hints.push(`Regenerates ${fmtPct(def.regenPctPerSec, 1)} health per second`);
  if (def.healAura) hints.push(`Mends nearby allies for ${fmtPct(def.healAura.healPctPerSec, 1)} per second`);
  return hints;
}

/* ------------------------------------------------------------------ */
/* TopBar                                                              */
/* ------------------------------------------------------------------ */

export interface TopBarProps {
  /** The current map. */
  map: MapDef;
  /** Live game state (wave, gold, lives, phase, difficulty, endless). */
  state: GameState;
  /** True while the pause modal / pause state is active. */
  paused?: boolean;
  /** True when sound is muted. */
  muted?: boolean;
  /**
   * Convenience inverse of `muted` — the shell may pass `soundOn={!settings.muted}`.
   * When provided it takes precedence over `muted`.
   */
  soundOn?: boolean;
  onPause?: () => void;
  /** Open the settings modal. */
  onOpenSettings?: () => void;
  onToggleSound?: () => void;
  /** Optional legacy alias for `onOpenSettings`. */
  onSettings?: () => void;
  /** Optional: an exit/leave control is rendered only when this is provided. */
  onExit?: () => void;
  className?: string;
}

export function TopBar({
  state,
  map,
  paused = false,
  muted: mutedProp = false,
  soundOn,
  onPause,
  onOpenSettings,
  onSettings,
  onExit,
  onToggleSound,
  className,
}: TopBarProps) {
  const muted = soundOn === undefined ? mutedProp : !soundOn;
  const difficulty = DIFFICULTIES[state.difficulty];
  const endless = isEndlessWave(state);
  const waveDef = getWaveDef(state.wave);
  const lowLives = state.lives <= Math.max(1, Math.ceil(state.maxLives * 0.25));
  const barPct = endless ? 1 : clamp01(state.wave / 20);
  const settingsHandler = onOpenSettings ?? onSettings;

  let kicker: string;
  if (state.phase === 'victory') kicker = 'Vigil held';
  else if (state.phase === 'defeat') kicker = 'Vigil lost';
  else if (state.phase === 'prep') kicker = endless ? 'Endless · next wave' : 'Next wave';
  else kicker = endless ? 'Endless · in progress' : waveDef.isBoss ? 'Boss wave' : 'Wave in progress';

  const waveNumber = state.wave > 20 ? String(state.wave) : String(state.wave).padStart(2, '0');

  const waveInfo = (
    <div className="ff-hud-wave" data-phase={state.phase}>
      <span className="ff-hud-wave__eyebrow">
        <span className={cx('ff-hud-wave__dot', state.phase === 'combat' && 'is-live', state.phase === 'defeat' && 'is-dead')} aria-hidden="true" />
        {kicker}
      </span>
      <div className="ff-hud-wave__line">
        <span className="ff-hud-wave__num numeric">{waveNumber}</span>
        <span className="ff-hud-wave__of">{endless ? '∞' : '/ 20'}</span>
      </div>
      <span className="ff-hud-wave__bar" aria-hidden="true">
        <span style={{ width: `${barPct * 100}%` }} />
      </span>
    </div>
  );

  return (
    <header className={cx('ff-hud-topbar', paused && 'is-paused', className)} aria-label="Watch overview">
      <div className="ff-hud-topbar__inner">
        <div className="ff-hud-brand">
          <FrostfallCrest size={44} className="ff-hud-brand__crest" />
          <div className="ff-hud-brand__text">
            <span className="ff-hud-brand__name">Frostfall</span>
            <span className="ff-hud-brand__sub">The Last Bastion</span>
          </div>
        </div>

        <span className="ff-hud-topbar__rule" aria-hidden="true" />

        <div className="ff-hud-map" title={`${map.name} — ${map.subtitle}`}>
          <span className="ff-hud-map__numeral" aria-hidden="true">
            {map.numeral}
          </span>
          <div className="ff-hud-map__text">
            <span className="ff-hud-map__name">{map.name}</span>
            <span className="ff-hud-map__meta">
              {difficulty?.name ?? state.difficulty}
              <span className="ff-hud-map__meta-sep" aria-hidden="true">
                ·
              </span>
              {map.difficultyLabel}
            </span>
          </div>
        </div>

        <div className="ff-hud-topbar__spacer" />

        <div className="ff-hud-wave-wrap">{waveInfo}</div>

        <div className="ff-hud-vitals" aria-label="Watch resources">
          <div className={cx('ff-hud-vital', 'ff-hud-vital--lives', lowLives && 'is-low')} title={`${state.lives} of ${state.maxLives} lives remain`}>
            <span className="ff-hud-vital__icon" aria-hidden="true">
              <Heart size={16} strokeWidth={2.1} />
            </span>
            <span className="ff-hud-vital__text">
              <span className="ff-hud-vital__label">Lives</span>
              <span className="ff-hud-vital__value numeric" aria-label={`${state.lives} of ${state.maxLives} lives`}>
                {state.lives}
                <small> / {state.maxLives}</small>
              </span>
            </span>
          </div>

          <div className={cx('ff-hud-vital', 'ff-hud-vital--gold')} title={`${fmtInt(state.gold)} gold in the war chest`}>
            <span className="ff-hud-vital__icon" aria-hidden="true">
              <Coins size={16} strokeWidth={2} />
            </span>
            <span className="ff-hud-vital__text">
              <span className="ff-hud-vital__label">Gold</span>
              <span className="ff-hud-vital__value numeric" aria-label={`${fmtInt(state.gold)} gold`}>
                {fmtInt(state.gold)}
              </span>
            </span>
          </div>
        </div>

        <div className="ff-hud-actions" role="group" aria-label="Game controls">
          <button
            type="button"
            className={cx('ff-hud-iconbtn', 'ff-hud-iconbtn--sound', muted && 'is-off')}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={muted}
            title={muted ? 'Unmute sound' : 'Mute sound'}
            onClick={onToggleSound}
            disabled={!onToggleSound}
          >
            {muted ? <VolumeX size={17} strokeWidth={1.9} /> : <Volume2 size={17} strokeWidth={1.9} />}
          </button>
          <button
            type="button"
            className={cx('ff-hud-iconbtn', 'ff-hud-iconbtn--pause', paused && 'is-active')}
            aria-label={paused ? 'Resume game' : 'Pause game'}
            aria-pressed={paused}
            title={paused ? 'Resume game' : 'Pause game'}
            onClick={onPause}
            disabled={!onPause || state.phase === 'victory' || state.phase === 'defeat'}
          >
            {paused ? <Play size={17} strokeWidth={2} /> : <Pause size={17} strokeWidth={2} />}
          </button>
          <button
            type="button"
            className="ff-hud-iconbtn ff-hud-iconbtn--settings"
            aria-label="Open settings"
            title="Settings"
            onClick={settingsHandler}
            disabled={!settingsHandler}
          >
            <Settings size={17} strokeWidth={1.9} />
          </button>
          {onExit && (
            <button
              type="button"
              className="ff-hud-iconbtn ff-hud-iconbtn--exit"
              aria-label="Leave the vigil and return to the campaign"
              title="Leave the vigil"
              onClick={onExit}
            >
              <LogOut size={17} strokeWidth={1.9} />
            </button>
          )}
        </div>
      </div>
      <span className="ff-hud-topbar__edge" aria-hidden="true" />
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* TowerShop                                                           */
/* ------------------------------------------------------------------ */

export interface TowerShopProps {
  /** Gold currently in the war chest. */
  gold: number;
  /** The tower type currently being placed, if any. */
  selected: TowerType | null;
  onSelect: (type: TowerType) => void;
  /** Hard-disable all blueprints (e.g. run over / watching a cutscene). */
  disabled?: boolean;
  /** Small note shown when the shop is disabled. */
  disabledReason?: string;
  className?: string;
}

export function TowerShop({ gold, selected, onSelect, disabled = false, disabledReason, className }: TowerShopProps) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const detailId = `${uid}-detail`;
  const [hovered, setHovered] = useState<TowerType | null>(null);
  const [focused, setFocused] = useState<TowerType | null>(null);

  const activeType = focused ?? hovered ?? selected ?? null;
  const activeDef = activeType ? TOWERS[activeType] : null;
  const activeCost = activeDef ? activeDef.levels[0].cost : 0;
  const activeAffordable = gold >= activeCost;
  const activeIsSelected = activeType !== null && activeType === selected;

  return (
    <section
      className={cx('ff-panel', 'ff-shop', disabled && 'is-disabled', className)}
      aria-labelledby={titleId}
    >
      <header className="ff-shop__head">
        <div className="ff-shop__heading">
          <p className="ff-eyebrow">
            <span className="ff-eyebrow__glyph" aria-hidden="true">
              ✦
            </span>
            The Armory
          </p>
          <h2 id={titleId} className="ff-shop__title">
            Tower Blueprints
          </h2>
        </div>
        <span className="ff-shop__purse" title="Gold available" aria-label={`${fmtInt(gold)} gold available`}>
          <Coins size={13} strokeWidth={2} aria-hidden="true" />
          <span className="numeric">{fmtInt(gold)}</span>
        </span>
      </header>

      <p className="ff-shop__hint">
        {disabled ? (
          <>
            <TriangleAlert size={12} aria-hidden="true" /> {disabledReason ?? 'Building is sealed for now.'}
          </>
        ) : (
          'Choose a sigil, then mark a build site beside the road.'
        )}
      </p>

      <div className="ff-shop__grid" role="group" aria-label="Tower blueprints — hotkeys 1 to 6">
        {TOWER_ORDER.map((type, index) => {
          const def = TOWERS[type];
          const cost = def.levels[0].cost;
          const affordable = gold >= cost;
          const isSelected = selected === type;
          const isActive = activeType === type;
          const shortage = Math.max(0, cost - gold);
          const hotkey = index + 1;
          return (
            <button
              key={type}
              type="button"
              className={cx(
                'ff-shop__card',
                `ff-shop__card--${type}`,
                isSelected && 'is-selected',
                !affordable && 'is-unaffordable',
                isActive && 'is-active',
              )}
              style={vars({ '--tower-color': def.color })}
              aria-pressed={isSelected}
              aria-keyshortcuts={String(hotkey)}
              aria-label={`${def.name}, ${def.role}, ${cost} gold${
                isSelected ? ', selected — click a build site or click again to cancel' : ''
              }${!affordable ? `, not enough gold (need ${shortage} more)` : ''}`}
              aria-describedby={detailId}
              title={`${def.name} — ${def.levels[0].description}`}
              disabled={disabled}
              onClick={() => onSelect(type)}
              onPointerEnter={() => setHovered(type)}
              onPointerLeave={() => setHovered((cur) => (cur === type ? null : cur))}
              onFocus={() => setFocused(type)}
              onBlur={() => setFocused((cur) => (cur === type ? null : cur))}
            >
              <span className="ff-shop__sigil" aria-hidden="true">
                <TowerSigil type={type} size={46} />
              </span>
              <span className="ff-shop__info">
                <span className="ff-shop__name">{def.name}</span>
                <span className="ff-shop__role">{def.role}</span>
                <span className={cx('ff-shop__cost', !affordable && 'is-short')}>
                  <Coins size={11} strokeWidth={2.2} aria-hidden="true" />
                  <span className="numeric">{cost}</span>
                  {!affordable && <span className="ff-shop__short">short {shortage}</span>}
                </span>
              </span>
              <span className="ff-shop__key" aria-hidden="true">
                {hotkey}
              </span>
              {isSelected && (
                <span className="ff-shop__tick" aria-hidden="true">
                  <Check size={11} strokeWidth={3} />
                </span>
              )}
              <span className="ff-shop__card-edge" aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <div
        className={cx('ff-shop__detail', activeDef && 'is-filled', activeDef && activeIsSelected && 'is-selected')}
        id={detailId}
      >
        {activeDef ? (
          <>
            <div className="ff-shop__detail-head">
              <span className="ff-shop__detail-name">{activeDef.name}</span>
              {activeIsSelected && (
                <span className="ff-shop__badge ff-shop__badge--placing">
                  <Check size={10} strokeWidth={2.8} aria-hidden="true" /> Placing
                </span>
              )}
              {!activeAffordable && (
                <span className="ff-shop__badge ff-shop__badge--short">
                  <TriangleAlert size={10} strokeWidth={2.2} aria-hidden="true" /> Need {activeCost - gold} more
                </span>
              )}
              <span className="ff-shop__detail-tag">{activeDef.tagline}</span>
            </div>
            <p className="ff-shop__detail-desc">{activeDef.levels[0].description}</p>
            <div className="ff-shop__detail-stats">
              {quickBlueprintStats(activeDef).map((stat) => (
                <span key={stat.label} className="ff-shop__mini-stat">
                  <span>{stat.label}</span>
                  <strong className="numeric">{stat.value}</strong>
                </span>
              ))}
              <span className="ff-shop__mini-stat ff-shop__mini-stat--school">
                <span>School</span>
                <strong>{SCHOOL_LABEL[activeDef.levels[0].school] ?? activeDef.levels[0].school}</strong>
              </span>
            </div>
          </>
        ) : (
          <div className="ff-shop__detail-empty">
            <span className="ff-shop__detail-crest" aria-hidden="true">
              <FrostfallCrest size={28} />
            </span>
            <div>
              <p className="ff-shop__detail-lead">Six sigils. One long night.</p>
              <p className="ff-shop__detail-desc">Hover a blueprint for its field notes. Select one, then mark a site beside the road.</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* TowerInspector                                                      */
/* ------------------------------------------------------------------ */

export interface TowerInspectorProps {
  /** The selected tower. */
  tower: Tower;
  /**
   * Effective stats for this tower. Pass `getTowerStats(state, tower)` so auras
   * and Rally are reflected. If omitted, base stats are derived from data.
   */
  stats?: EffectiveTowerStats;
  /** Gold currently available for upgrades. */
  gold: number;
  /** Upgrade one tier, or awaken a mastery at level 3 by passing `'a' | 'b'`. */
  onUpgrade?: (towerId: number, mastery?: MasteryId) => void;
  onSell?: (towerId: number) => void;
  onSetTargeting?: (towerId: number, mode: TargetingMode) => void;
  onClose?: () => void;
  /** Override the sell refund; defaults to floor(totalSpent * 0.7). */
  sellValue?: number;
  /** Disable upgrade / sell / targeting actions (run over, etc.). */
  disabled?: boolean;
  className?: string;
}

export function TowerInspector({
  tower,
  stats: statsProp,
  gold,
  onUpgrade,
  onSell,
  onSetTargeting,
  onClose,
  sellValue,
  disabled = false,
  className,
}: TowerInspectorProps) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const def = TOWERS[tower.type];
  const stats = statsProp ?? deriveTowerStats(tower);
  const currentDef = stats.def ?? getTowerLevelDef(def, tower.level, tower.mastery);
  const isSupport = tower.type === 'ward';
  const isMaxed = tower.level >= 4;
  const masteryId: MasteryId = tower.mastery ?? 'a';
  const masteryDef = def.masteries[masteryId];
  const masteryHint = def.masteryHints[masteryId];

  const sellRefund = Math.max(0, Math.floor(sellValue ?? tower.totalSpent * 0.7));

  const nextDef: TowerLevelDef | null = tower.level === 1 ? def.levels[1] : tower.level === 2 ? def.levels[2] : null;
  const upgradeCost = nextDef?.cost ?? 0;
  const canAffordUpgrade = gold >= upgradeCost;
  const upgradeLocked = disabled || !canAffordUpgrade || !onUpgrade;

  const effectChips = getEffectChips(stats);
  const hasBuffs = stats.buffDamagePct > 0.0001 || stats.buffRangePct > 0.0001 || stats.buffRatePct > 0.0001 || stats.rallyActive;

  const aura = stats.aura ?? stats.def?.aura ?? currentDef.aura ?? null;
  const attackerCells = [
    { label: 'Damage', value: fmtInt(stats.damage), sub: SCHOOL_LABEL[stats.school] ?? capitalize(stats.school), buffed: stats.buffDamagePct > 0.0001 },
    { label: 'Rate', value: fmtRate(stats.fireRate), sub: 'attacks / sec', buffed: stats.buffRatePct > 0.0001 || stats.rallyActive },
    { label: 'Range', value: `${Math.round(stats.range)}`, sub: 'world px', buffed: stats.buffRangePct > 0.0001 },
    { label: 'DPS', value: fmtInt(stats.damage * stats.fireRate), sub: 'per second', buffed: stats.buffDamagePct > 0.0001 || stats.buffRatePct > 0.0001 || stats.rallyActive },
  ];
  const supportCells = [
    { label: 'Aura', value: `${Math.round(stats.range)}`, sub: 'px radius', buffed: false },
    { label: 'Empower', value: `+${fmtPct(aura?.damagePct ?? 0)}`, sub: 'tower damage', buffed: false },
    { label: 'Reach', value: `+${fmtPct(aura?.rangePct ?? 0)}`, sub: 'tower range', buffed: false },
    { label: 'Haste', value: `+${fmtPct(aura?.ratePct ?? 0)}`, sub: 'attack speed', buffed: false },
  ];
  const statCells = isSupport ? supportCells : attackerCells;

  const deltas = nextDef ? upgradeDeltas(currentDef, nextDef, 5) : [];
  const masteryOptions = (['a', 'b'] as const).map((id) => {
    const mDef = def.masteries[id];
    return { id, def: mDef, hint: def.masteryHints[id], cost: mDef.cost, affordable: gold >= mDef.cost };
  });
  const cheapestMastery = Math.min(...masteryOptions.map((m) => m.cost));
  const anyMasteryAffordable = masteryOptions.some((m) => m.affordable);

  const currentTargeting = TARGETING_OPTIONS.find((option) => option.mode === tower.targeting) ?? TARGETING_OPTIONS[0];

  return (
    <section
      className={cx('ff-panel', 'ff-inspector', `ff-inspector--${tower.type}`, isMaxed && 'is-maxed', disabled && 'is-disabled', className)}
      style={vars({ '--tower-color': def.color })}
      aria-labelledby={titleId}
    >
      <header className="ff-inspector__head">
        <span className="ff-inspector__sigil" aria-hidden="true">
          <TowerSigil type={tower.type} size={50} />
        </span>
        <div className="ff-inspector__ident">
          <p className="ff-eyebrow">
            {def.name}
            <span className="ff-eyebrow__dot" aria-hidden="true">
              ·
            </span>
            {def.role}
          </p>
          <h2 id={titleId} className="ff-inspector__name">
            {currentDef.name}
          </h2>
        </div>
        {onClose && (
          <button type="button" className="ff-inspector__close" onClick={onClose} aria-label="Close tower inspector" title="Close inspector (Esc)">
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </header>

      <div className="ff-inspector__tierrow">
        <span className="ff-inspector__pips" role="img" aria-label={`Tower tier ${tower.level} of 4`}>
          {[1, 2, 3, 4].map((n) => (
            <span key={n} className={cx('ff-inspector__pip', n <= tower.level && 'is-on', n === 4 && 'is-mastery', n === tower.level && 'is-current')} aria-hidden="true" />
          ))}
        </span>
        <span className="ff-inspector__tierlabel">
          {isMaxed ? (
            <>
              Mastery <span className="ff-inspector__tiername">· {masteryDef.name}</span>
            </>
          ) : (
            <>
              Tier {roman(tower.level)} <span className="ff-inspector__tiername">of IV</span>
            </>
          )}
        </span>
        <span className="ff-inspector__tierhint">{isMaxed ? masteryHint : tower.type === 'ward' ? 'Aura support' : `${fmtInt(tower.kills)} kills`}</span>
      </div>

      <p className="ff-inspector__desc">{currentDef.description}</p>

      <div className="ff-inspector__stats" aria-label="Effective stats">
        {statCells.map((cell) => (
          <div key={cell.label} className={cx('ff-inspector__stat', cell.buffed && 'is-buffed')}>
            <span className="ff-inspector__stat-label">{cell.label}</span>
            <strong className="ff-inspector__stat-value numeric">{cell.value}</strong>
            <span className="ff-inspector__stat-sub">{cell.sub}</span>
          </div>
        ))}
      </div>

      {hasBuffs && (
        <div className="ff-inspector__buffs" aria-label="Active empowerments">
          <span className="ff-inspector__buffs-label">
            <Sparkles size={11} strokeWidth={2} aria-hidden="true" /> Empowered
          </span>
          {stats.buffDamagePct > 0.0001 && (
            <span className="ff-inspector__buff ff-inspector__buff--gold">
              +{fmtPct(stats.buffDamagePct)} damage
            </span>
          )}
          {stats.buffRangePct > 0.0001 && (
            <span className="ff-inspector__buff ff-inspector__buff--frost">
              +{fmtPct(stats.buffRangePct)} range
            </span>
          )}
          {stats.buffRatePct > 0.0001 && (
            <span className="ff-inspector__buff ff-inspector__buff--jade">
              +{fmtPct(stats.buffRatePct)} attack speed
            </span>
          )}
          {stats.rallyActive && (
            <span className="ff-inspector__buff ff-inspector__buff--ember">
              <Flame size={10} strokeWidth={2.1} aria-hidden="true" /> Rally active
            </span>
          )}
        </div>
      )}

      {effectChips.length > 0 && (
        <div className="ff-inspector__traits" aria-label="Field effects">
          {effectChips.map((chip) => (
            <span key={`${chip.label}-${chip.value}`} className={cx('ff-inspector__trait', `ff-inspector__trait--${chip.tone}`)}>
              <span className="ff-inspector__trait-label">{chip.label}</span>
              <span className="ff-inspector__trait-value numeric">{chip.value}</span>
            </span>
          ))}
        </div>
      )}

      {nextDef && (
        <section className="ff-inspector__upgrade" aria-label="Upgrade preview">
          <div className="ff-inspector__section-head">
            <span className="ff-eyebrow">
              <ChevronUp size={12} strokeWidth={2.2} aria-hidden="true" /> Next tier
            </span>
            <span className="ff-inspector__nextname">{nextDef.name}</span>
          </div>
          {deltas.length > 0 && (
            <div className="ff-inspector__deltas">
              {deltas.map((delta) => (
                <span key={delta.label} className={cx('ff-inspector__delta', delta.down && 'is-down')}>
                  <span className="ff-inspector__delta-label">{delta.label}</span>
                  <span className="ff-inspector__delta-from numeric">{delta.from}</span>
                  <ChevronRight size={10} strokeWidth={2.4} aria-hidden="true" />
                  <span className="ff-inspector__delta-to numeric">{delta.to}</span>
                </span>
              ))}
            </div>
          )}
          <p className="ff-inspector__nextdesc">{nextDef.description}</p>
          <button
            type="button"
            className={cx('ff-inspector__buy', !canAffordUpgrade && 'is-short')}
            onClick={() => onUpgrade?.(tower.id)}
            disabled={upgradeLocked}
            title={
              disabled
                ? 'Commands are sealed while the watch is paused or ended'
                : !canAffordUpgrade
                  ? `Need ${upgradeCost - gold} more gold`
                  : `Upgrade to ${nextDef.name} for ${upgradeCost} gold`
            }
          >
            <span className="ff-inspector__buy-main">
              <ArrowUp size={14} strokeWidth={2.2} aria-hidden="true" />
              Upgrade
            </span>
            <span className="ff-inspector__buy-cost">
              <Coins size={13} strokeWidth={2.2} aria-hidden="true" />
              <span className="numeric">{fmtInt(upgradeCost)}</span>
            </span>
          </button>
          {!canAffordUpgrade && !disabled && (
            <p className="ff-inspector__note">
              <TriangleAlert size={11} strokeWidth={2} aria-hidden="true" /> Need {fmtInt(upgradeCost - gold)} more gold for this tier.
            </p>
          )}
        </section>
      )}

      {tower.level === 3 && (
        <section className="ff-inspector__mastery" aria-label="Choose a mastery">
          <div className="ff-inspector__section-head">
            <span className="ff-eyebrow">
              <Crown size={12} strokeWidth={2} aria-hidden="true" /> Choose a mastery
            </span>
            <span className="ff-inspector__mastery-sub">One path. The final tier.</span>
          </div>
          <div className="ff-inspector__masteries">
            {masteryOptions.map(({ id, def: mDef, hint, cost, affordable }) => {
              const mDeltas = upgradeDeltas(currentDef, mDef, 3);
              const locked = disabled || !affordable || !onUpgrade;
              const missing = Math.max(0, cost - gold);
              return (
                <button
                  key={id}
                  type="button"
                  className={cx('ff-inspector__mastery-card', `ff-inspector__mastery-card--${id}`, !affordable && 'is-short')}
                  onClick={() => onUpgrade?.(tower.id, id)}
                  disabled={locked}
                  aria-label={`Awaken ${mDef.name} mastery (${hint}) for ${cost} gold: ${mDef.description}`}
                  title={!affordable ? `Need ${missing} more gold` : `Awaken ${mDef.name} for ${cost} gold`}
                >
                  <span className="ff-inspector__mastery-top">
                    <span className="ff-inspector__mastery-mark" aria-hidden="true">
                      {id === 'a' ? 'I' : 'II'}
                    </span>
                    <span className="ff-inspector__mastery-hint">{hint}</span>
                  </span>
                  <span className="ff-inspector__mastery-name">{mDef.name}</span>
                  <span className="ff-inspector__mastery-desc">{mDef.description}</span>
                  {mDeltas.length > 0 && (
                    <span className="ff-inspector__mastery-deltas">
                      {mDeltas.map((delta) => (
                        <span key={delta.label} className="ff-inspector__mastery-delta">
                          <span>{delta.label}</span>
                          <strong className="numeric">{delta.to}</strong>
                        </span>
                      ))}
                    </span>
                  )}
                  <span className="ff-inspector__mastery-foot">
                    <span className="ff-inspector__mastery-cost">
                      <Coins size={12} strokeWidth={2.1} aria-hidden="true" />
                      <span className="numeric">{fmtInt(cost)}</span>
                    </span>
                    <span className="ff-inspector__mastery-cta">
                      {affordable ? 'Awaken' : `Short ${missing}`}
                      <ArrowUp size={11} strokeWidth={2.3} aria-hidden="true" />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {!anyMasteryAffordable && !disabled && (
            <p className="ff-inspector__note">
              <TriangleAlert size={11} strokeWidth={2} aria-hidden="true" /> Need {fmtInt(cheapestMastery - gold)} more gold to awaken a mastery.
            </p>
          )}
        </section>
      )}

      {isMaxed && (
        <div className="ff-inspector__maxed" role="status">
          <span className="ff-inspector__maxed-crest" aria-hidden="true">
            <Crown size={19} strokeWidth={1.8} />
          </span>
          <div className="ff-inspector__maxed-text">
            <p className="ff-eyebrow">Mastery awakened</p>
            <p className="ff-inspector__maxed-name">
              {masteryDef.name} <span>· {masteryHint}</span>
            </p>
            <p className="ff-inspector__maxed-desc">Fully awakened. No further tiers remain for this tower.</p>
          </div>
        </div>
      )}

      <div className="ff-inspector__targeting">
        <div className="ff-inspector__targeting-head">
          <span className="ff-inspector__field-label">
            <Crosshair size={12} strokeWidth={2} aria-hidden="true" /> Targeting
          </span>
          <span className="ff-inspector__targeting-note">
            {isSupport ? 'Support towers do not fire.' : currentTargeting.hint.split('—')[1]?.trim()}
          </span>
        </div>
        {isSupport ? (
          <p className="ff-inspector__targeting-support">
            <Shield size={12} strokeWidth={2} aria-hidden="true" /> Runewards lend their strength; no attack priority is needed.
          </p>
        ) : (
          <div className="ff-inspector__modes" role="group" aria-label="Targeting priority">
            {TARGETING_OPTIONS.map(({ mode, label, hint, Icon }) => (
              <button
                key={mode}
                type="button"
                className={cx('ff-inspector__mode', tower.targeting === mode && 'is-active')}
                aria-pressed={tower.targeting === mode}
                aria-label={hint}
                title={hint}
                onClick={() => onSetTargeting?.(tower.id, mode)}
                disabled={disabled || !onSetTargeting}
              >
                <Icon size={12} strokeWidth={2} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="ff-inspector__record" aria-label="Tower record">
        <div className="ff-inspector__record-cell">
          <span>Kills</span>
          <strong className="numeric">{fmtInt(tower.kills)}</strong>
        </div>
        <div className="ff-inspector__record-cell" title={`${fmtInt(tower.damageDone)} damage dealt`}>
          <span>Damage</span>
          <strong className="numeric">{fmtCompact(tower.damageDone)}</strong>
        </div>
        <div className="ff-inspector__record-cell">
          <span>Shots</span>
          <strong className="numeric">{isSupport ? '—' : fmtInt(tower.shots)}</strong>
        </div>
      </div>

      <footer className="ff-inspector__foot">
        <button
          type="button"
          className="ff-inspector__sell"
          onClick={() => onSell?.(tower.id)}
          disabled={disabled || !onSell}
          aria-label={`Sell ${currentDef.name} for ${fmtInt(sellRefund)} gold`}
          title={`Recover ${fmtInt(sellRefund)} gold — 70% of the ${fmtInt(tower.totalSpent)} gold invested`}
        >
          <span className="ff-inspector__sell-main">
            <Undo2 size={14} strokeWidth={2} aria-hidden="true" /> Sell tower
          </span>
          <span className="ff-inspector__sell-refund">
            <Coins size={12} strokeWidth={2.2} aria-hidden="true" />
            <span className="numeric">+{fmtInt(sellRefund)}</span>
          </span>
        </button>
      </footer>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* WaveIntel                                                           */
/* ------------------------------------------------------------------ */

export interface WaveIntelProps {
  state: GameState;
  /** Call the upcoming wave early during prep (grants the early-call bonus). */
  onCallWave?: () => void;
  callWaveDisabled?: boolean;
  className?: string;
}

export function WaveIntel({ state, onCallWave, callWaveDisabled = false, className }: WaveIntelProps) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const waveDef = getWaveDef(state.wave);
  const endless = isEndlessWave(state);
  const ended = state.phase === 'victory' || state.phase === 'defeat';

  /* ---- ended states: calm summary, no threat list ---- */
  if (ended) {
    const victory = state.phase === 'victory';
    return (
      <section className={cx('ff-panel', 'ff-intel', 'is-ended', victory ? 'is-victory' : 'is-defeat', className)} aria-labelledby={titleId}>
        <header className="ff-intel__head">
          <div className="ff-intel__heading">
            <p className="ff-eyebrow">
              <span className="ff-eyebrow__glyph" aria-hidden="true">
                ✦
              </span>
              Wave Intel
            </p>
            <h2 id={titleId} className="ff-intel__title">
              <span className="ff-intel__wave">{victory ? 'Vigil held' : 'Vigil lost'}</span>
            </h2>
            <p className="ff-intel__sub">{victory ? 'The last wave is broken.' : `Wave ${waveNumeral(state.wave).replace('Wave ', '')} broke the watch.`}</p>
          </div>
          <span className={cx('ff-intel__seal', victory ? 'is-victory' : 'is-defeat')} aria-hidden="true">
            {victory ? <Crown size={18} strokeWidth={1.7} /> : <Skull size={18} strokeWidth={1.7} />}
          </span>
        </header>
        <div className="ff-intel__ended">
          <p className="ff-intel__ended-lead">{victory ? 'The pass endures.' : 'The dead pour through the pass.'}</p>
          <p className="ff-intel__ended-copy">
            {victory
              ? `Wave ${roman(state.wave)} is won. The hearth-fires still burn beyond the gate.`
              : 'Rally what remains of the watch — or sound the horn and try the night again.'}
          </p>
        </div>
      </section>
    );
  }

  const units = summarizeWave(waveDef);
  const boss = units.find((unit) => unit.def.isBoss) ?? null;
  const others = units.filter((unit) => !unit.def.isBoss);
  const totalUnits = units.reduce((sum, unit) => sum + unit.count, 0);
  const bossHints = boss ? bossMechanicHints(boss.def) : [];
  const tip = waveDef.tip;
  const isPrep = state.phase === 'prep';
  const prepSeconds = Math.max(0, state.prepTimer);
  const bonus = Math.max(0, Math.ceil(prepSeconds));
  const prepFrac = clamp01(prepSeconds / Math.max(0.001, state.prepDuration));
  const alive = state.enemies.reduce((count, enemy) => count + (enemy.alive ? 1 : 0), 0);
  const inbound = state.spawnQueue.length;
  const displayName = displayWaveName(state.wave, waveDef);

  let kicker: string;
  if (isPrep) kicker = endless ? 'Endless · Next wave' : waveDef.isBoss ? 'Boss wave incoming' : 'Next wave';
  else kicker = endless ? 'Endless · In progress' : waveDef.isBoss ? 'Boss wave' : 'Wave in progress';

  const callDisabled = callWaveDisabled || !onCallWave;

  return (
    <section
      className={cx('ff-panel', 'ff-intel', waveDef.isBoss && 'is-boss-wave', endless && 'is-endless', className)}
      aria-labelledby={titleId}
    >
      <header className="ff-intel__head">
        <div className="ff-intel__heading">
          <p className="ff-eyebrow">
            <span className="ff-eyebrow__glyph" aria-hidden="true">
              ✦
            </span>
            Wave Intel
            <span className="ff-intel__phase">
              <span className={cx('ff-intel__phase-dot', !isPrep && 'is-live')} aria-hidden="true" />
              {isPrep ? 'Incoming' : 'Engaged'}
            </span>
          </p>
          <h2 id={titleId} className="ff-intel__title">
            <span className="ff-intel__wave">{waveNumeral(state.wave)}</span>
            <span className="ff-intel__name">{displayName}</span>
          </h2>
          <p className="ff-intel__sub">{waveDef.subtitle}</p>
        </div>
        <div className="ff-intel__head-side">
          {boss ? (
            <span className="ff-intel__alert">
              <Crown size={10} strokeWidth={2.2} aria-hidden="true" /> Boss
            </span>
          ) : (
            <span className="ff-intel__foes" title={`${totalUnits} foes in this wave`}>
              <Skull size={11} strokeWidth={2} aria-hidden="true" />
              <span className="numeric">{totalUnits}</span> foes
            </span>
          )}
        </div>
      </header>

      {boss && (
        <div className="ff-intel__boss-wrap">
          <div className="ff-intel__boss">
            <span className="ff-intel__boss-sigil" aria-hidden="true">
              <EnemySigil type={boss.type} size={48} />
            </span>
            <div className="ff-intel__boss-main">
              <p className="ff-intel__boss-kicker">
                <Crown size={10} strokeWidth={2.2} aria-hidden="true" /> Boss encounter
              </p>
              <p className="ff-intel__boss-name">{boss.def.name}</p>
              <p className="ff-intel__boss-epithet">{boss.def.epithet}</p>
              <div className="ff-intel__boss-traits">
                {getEnemyTraits(boss.def)
                  .filter((trait) => trait.key !== 'boss')
                  .map((trait) => (
                    <span key={trait.key} className={cx('ff-intel__trait', `ff-intel__trait--${trait.key}`)} title={trait.title}>
                      {traitIcon(trait.key)}
                      {trait.label}
                    </span>
                  ))}
              </div>
            </div>
          </div>
          {bossHints.length > 0 && (
            <ul className="ff-intel__boss-hints" aria-label="Boss mechanics">
              {bossHints.map((hint) => (
                <li key={hint}>{hint}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {others.length > 0 && (
        <ul className="ff-intel__comp" aria-label="Wave composition">
          {others.map(({ type, count, def }) => {
            const traits = getEnemyTraits(def);
            return (
              <li
                key={type}
                className="ff-intel__unit"
                title={`${def.name} — ${def.description}`}
                aria-label={`${count} ${def.name}${count === 1 ? '' : 's'}${traits.length ? `; ${traits.map((t) => t.title).join('; ')}` : ''}`}
              >
                <span className="ff-intel__unit-sigil" aria-hidden="true">
                  <EnemySigil type={type} size={32} />
                </span>
                <span className="ff-intel__unit-info">
                  <span className="ff-intel__unit-line">
                    <span className="ff-intel__unit-name">{def.name}</span>
                    <span className="ff-intel__unit-count numeric">×{count}</span>
                  </span>
                  {traits.length > 0 && (
                    <span className="ff-intel__unit-traits">
                      {traits.map((trait) => (
                        <span key={trait.key} className={cx('ff-intel__trait', `ff-intel__trait--${trait.key}`)} title={trait.title}>
                          {traitIcon(trait.key)}
                          {trait.label}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {tip && (
        <div className="ff-intel__tip">
          <span className="ff-intel__tip-icon" aria-hidden="true">
            <Sparkles size={13} strokeWidth={1.9} />
          </span>
          <p className="ff-intel__tip-text">
            <span className="ff-intel__tip-label">Watch advice</span>
            {tip}
          </p>
        </div>
      )}

      {isPrep ? (
        <footer className="ff-intel__foot">
          <div className="ff-intel__prep">
            <span className="ff-intel__prep-label">
              <Hourglass size={11} strokeWidth={2} aria-hidden="true" /> Next wave in
            </span>
            <span className="ff-intel__timer numeric" role="timer" aria-label={`${Math.ceil(prepSeconds)} seconds until the next wave`}>
              {fmtCountdown(prepSeconds)}
            </span>
            <span className="ff-intel__prepbar" aria-hidden="true">
              <span style={{ width: `${prepFrac * 100}%` }} />
            </span>
          </div>
          <button
            type="button"
            className="ff-intel__call"
            onClick={() => onCallWave?.()}
            disabled={callDisabled}
            aria-label={bonus > 0 ? `Call wave early and earn ${bonus} gold` : 'Call wave'}
            title={
              callDisabled
                ? 'The wave cannot be called right now'
                : bonus > 0
                  ? `Call the wave now and earn ${bonus} gold`
                  : 'Call the wave now'
            }
          >
            <span className="ff-intel__call-main">
              <FastForward size={14} strokeWidth={2.2} aria-hidden="true" />
              Call wave
            </span>
            {bonus > 0 && (
              <span className="ff-intel__call-bonus" aria-hidden="true">
                <Coins size={11} strokeWidth={2.2} />
                <span className="numeric">+{bonus}</span>
              </span>
            )}
          </button>
        </footer>
      ) : (
        <footer className="ff-intel__foot ff-intel__foot--combat">
          <div className="ff-intel__live" role="status">
            <span className="ff-intel__live-dot" aria-hidden="true" />
            <div className="ff-intel__live-text">
              <span className="ff-intel__live-title">Wave in progress</span>
              <span className="ff-intel__live-sub">
                <span className="numeric">{alive}</span> on the road
                {inbound > 0 && (
                  <>
                    <span className="ff-intel__live-sep" aria-hidden="true">
                      ·
                    </span>
                    <span className="numeric">{inbound}</span> still to come
                  </>
                )}
              </span>
            </div>
            <span className="ff-intel__live-bars" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        </footer>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* AbilityDock                                                         */
/* ------------------------------------------------------------------ */

export interface AbilityDockProps {
  state: GameState;
  /** Point ability currently being aimed on the field (if any). */
  activeAbility?: AbilityId | null;
  /**
   * Called when a ready ability is clicked. Start aiming for `nova` / `starfall`;
   * cast `rally` immediately (or toggle aiming off when the active ability is clicked again).
   */
  onActivate: (abilityId: AbilityId) => void;
  /** If provided, a Cancel button is shown while aiming. */
  onCancelAim?: () => void;
  /** Hard-disable the dock (e.g. a modal is open). Ended phases are disabled automatically. */
  disabled?: boolean;
  className?: string;
}

function abilityNumbers(def: AbilityDef, wave: number): Array<{ label: string; value: string }> {
  const out: Array<{ label: string; value: string }> = [];
  if (def.baseDamage != null) {
    const total = def.baseDamage + (def.damagePerWave ?? 0) * wave;
    out.push({ label: 'Damage', value: fmtInt(total) });
  }
  if (def.radius != null) out.push({ label: 'Radius', value: `${def.radius} px` });
  if (def.slowPct != null) out.push({ label: 'Slow', value: `${fmtPct(def.slowPct)} · ${fmtRate(def.slowDuration ?? 0)}s` });
  if (def.delay != null) out.push({ label: 'Impact', value: `after ${fmtRate(def.delay)}s` });
  if (def.hastePct != null) out.push({ label: 'Haste', value: `+${fmtPct(def.hastePct)} · ${fmtRate(def.hasteDuration ?? 0)}s` });
  return out;
}

export function AbilityDock({ state, activeAbility = null, onActivate, onCancelAim, disabled = false, className }: AbilityDockProps) {
  const uid = useId();
  const locked = disabled || !isActivePhase(state);
  const activeDef = activeAbility ? ABILITIES[activeAbility] : null;

  return (
    <div className={cx('ff-dock', locked && 'is-disabled', activeDef && 'is-aiming', className)} role="group" aria-label="Hero abilities">
      {activeDef && (
        <div className="ff-dock__aim" role="status">
          <span className="ff-dock__aim-mark" aria-hidden="true">
            <AbilitySigil type={activeDef.id} size={28} />
          </span>
          <span className="ff-dock__aim-text">
            <b>{activeDef.name}</b>
            <span>{activeDef.target === 'point' ? 'Choose a point on the field' : 'Ready to cast'}</span>
            <span className="ff-dock__aim-hint">Right-click or Esc to cancel</span>
          </span>
          {onCancelAim && (
            <button type="button" className="ff-dock__aim-cancel" onClick={onCancelAim} aria-label={`Cancel aiming ${activeDef.name}`}>
              <X size={12} strokeWidth={2.2} aria-hidden="true" /> Cancel
            </button>
          )}
        </div>
      )}

      <div className="ff-dock__row">
        {ABILITY_ORDER.map((id) => {
          const def = ABILITIES[id];
          const cooldown = Math.max(0, state.abilities[id] ?? 0);
          const onCooldown = cooldown > 0.001;
          const aiming = activeAbility === id;
          const ready = !locked && !onCooldown;
          const sweep = def.cooldown > 0 ? clamp01(cooldown / def.cooldown) : 0;
          const tipId = `${uid}-tip-${id}`;
          const aria = locked
            ? `${def.name} (${def.key}): unavailable`
            : aiming
              ? `${def.name} (${def.key}): aiming — choose a target point`
              : onCooldown
                ? `${def.name} (${def.key}): on cooldown, ${Math.ceil(cooldown)} seconds remaining`
                : `${def.name} (${def.key}): ready`;

          return (
            <div
              key={id}
              className={cx(
                'ff-dock__slot',
                `ff-dock__slot--${id}`,
                aiming && 'is-aiming',
                ready && 'is-ready',
                onCooldown && 'is-cooling',
                locked && 'is-locked',
              )}
            >
              <button
                type="button"
                className={cx(
                  'ff-dock__ability',
                  `ff-dock__ability--${id}`,
                  aiming && 'is-aiming',
                  ready && 'is-ready',
                  onCooldown && 'is-cooling',
                  locked && 'is-locked',
                )}
                style={vars({ '--ability-color': def.color })}
                aria-label={aria}
                aria-pressed={def.target === 'point' ? aiming : undefined}
                aria-disabled={!ready || undefined}
                aria-describedby={tipId}
                disabled={locked}
                onClick={() => {
                  if (!ready) return;
                  onActivate(id);
                }}
              >
                <span className="ff-dock__sigil" aria-hidden="true">
                  <AbilitySigil type={id} size={42} />
                  {onCooldown && <span className="ff-dock__sweep" style={vars({ '--ff-cd': sweep })} />}
                  {onCooldown && (
                    <span className="ff-dock__seconds numeric">{Math.ceil(cooldown)}</span>
                  )}
                </span>
                <kbd className="ff-dock__key" aria-hidden="true">
                  {def.key}
                </kbd>
                {aiming && (
                  <span className="ff-dock__aimmark" aria-hidden="true">
                    <Crosshair size={12} strokeWidth={2.4} />
                  </span>
                )}
                {!onCooldown && !locked && <span className="ff-dock__lamp" aria-hidden="true" />}
              </button>

              <div className="ff-dock__tip" id={tipId} role="tooltip">
                <div className="ff-dock__tip-head">
                  <span className="ff-dock__tip-sigil" aria-hidden="true">
                    <AbilitySigil type={id} size={32} />
                  </span>
                  <div>
                    <p className="ff-dock__tip-name">{def.name}</p>
                    <p className="ff-dock__tip-kind">
                      <kbd>{def.key}</kbd>
                      {def.target === 'point' ? 'Aimed ability' : 'Battle cry'} · {def.cooldown}s cooldown
                    </p>
                  </div>
                </div>
                <p className="ff-dock__tip-desc">{def.description}</p>
                <div className="ff-dock__tip-stats">
                  {abilityNumbers(def, state.wave).map((num) => (
                    <span key={num.label} className="ff-dock__tip-stat">
                      <span>{num.label}</span>
                      <strong className="numeric">{num.value}</strong>
                    </span>
                  ))}
                </div>
                <p className="ff-dock__tip-foot">
                  <span>Scaled for wave {state.wave > 20 ? state.wave : roman(state.wave)}</span>
                  <span className={cx('ff-dock__tip-status', ready ? 'is-ready' : onCooldown ? 'is-cooling' : 'is-locked')}>
                    {locked ? 'Unavailable' : aiming ? 'Choose a target' : onCooldown ? `Ready in ${Math.ceil(cooldown)}s` : 'Ready to cast'}
                  </span>
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* BossBar                                                             */
/* ------------------------------------------------------------------ */

export interface BossBarProps {
  state: GameState;
  /**
   * Optional living boss override. Omit to derive the first living boss from
   * `state.enemies`; pass `null` to force the bar hidden.
   */
  boss?: Enemy | null;
  className?: string;
}

export function BossBar({ state, boss, className }: BossBarProps) {
  const target = boss === undefined ? findLivingBoss(state) : boss;
  if (!target || !target.alive || target.hp <= 0) return null;

  const def = ENEMIES[target.type];
  const pct = clamp01(target.hp / Math.max(1, target.maxHp));
  const pctText = `${Math.ceil(pct * 100)}%`;
  const summonAt = def.summonAt ?? [];
  const summonsDone = Math.max(0, Math.min(summonAt.length, target.summonsDone ?? 0));
  const nextSummon = summonAt[summonsDone] ?? null;
  const allSummonsDone = summonAt.length > 0 && nextSummon === null;
  const enragedNow = Boolean(target.enraged);
  const thresholds = [
    ...summonAt.map((s) => ({ pct: s.hpPct, kind: 'summon' as const, label: `Calls ${ENEMIES[s.enemy].name.toLowerCase()}${s.count > 1 ? 's' : ''}` })),
    ...(def.enrageAt != null ? [{ pct: def.enrageAt, kind: 'enrage' as const, label: 'Enrage threshold' }] : []),
  ].sort((a, b) => b.pct - a.pct);

  const nextSummonLabel = nextSummon
    ? `Calls ${(ENEMIES[nextSummon.enemy].name).toLowerCase()}${nextSummon.count > 1 ? 's' : ''} at ≤${fmtPct(nextSummon.hpPct)}`
    : null;

  return (
    <section
      className={cx('ff-boss', enragedNow && 'is-enraged', allSummonsDone && 'is-court-called', className)}
      style={vars({ '--boss-color': def.color })}
      aria-label={`Boss: ${def.name}, ${def.epithet}`}
    >
      <span className="ff-boss__crest" aria-hidden="true">
        <EnemySigil type={def.type} size={54} />
      </span>
      <div className="ff-boss__main">
        <div className="ff-boss__head">
          <div className="ff-boss__names">
            <p className="ff-boss__kicker">
              <Crown size={11} strokeWidth={2.2} aria-hidden="true" />
              Boss encounter
              {enragedNow && (
                <span className="ff-boss__rage">
                  <Flame size={11} strokeWidth={2.2} aria-hidden="true" /> Enraged
                </span>
              )}
            </p>
            <div className="ff-boss__titleline">
              <h2 className="ff-boss__name">{def.name}</h2>
              <span className="ff-boss__epithet">{def.epithet}</span>
            </div>
          </div>
          <div className="ff-boss__readout">
            <span className="ff-boss__pct numeric">{pctText}</span>
            <span className="ff-boss__hp numeric">
              {fmtCompact(Math.max(0, target.hp))} <span>/ {fmtCompact(target.maxHp)}</span>
            </span>
          </div>
        </div>

        <div
          className="ff-boss__track"
          role="progressbar"
          aria-label={`${def.name} health`}
          aria-valuemin={0}
          aria-valuemax={Math.round(target.maxHp)}
          aria-valuenow={Math.max(0, Math.round(target.hp))}
          aria-valuetext={`${pctText} — ${fmtInt(target.hp)} of ${fmtInt(target.maxHp)} health`}
        >
          <span className="ff-boss__fill" style={{ width: `${pct * 100}%` }} />
          <span className="ff-boss__gloss" aria-hidden="true" />
          {thresholds.map((marker) => (
            <span
              key={`${marker.kind}-${marker.pct}`}
              className={cx('ff-boss__mark', `ff-boss__mark--${marker.kind}`, marker.pct >= pct && 'is-passed')}
              style={{ left: `${marker.pct * 100}%` }}
              title={`${marker.label} at ${fmtPct(marker.pct)} health`}
              aria-hidden="true"
            />
          ))}
        </div>

        <div className="ff-boss__hints">
          {def.enrageAt != null && (
            <span className={cx('ff-boss__hint', 'ff-boss__hint--rage', enragedNow && 'is-active')}>
              <Flame size={11} strokeWidth={2.1} aria-hidden="true" />
              {enragedNow
                ? `Enraged — +${fmtPct(def.enrageSpeedPct ?? 0)} speed`
                : `Enrages at ≤${fmtPct(def.enrageAt)}${def.enrageSpeedPct ? ` (+${fmtPct(def.enrageSpeedPct)} speed)` : ''}`}
            </span>
          )}
          {summonAt.length > 0 && (
            <span className={cx('ff-boss__hint', 'ff-boss__hint--summon', allSummonsDone && 'is-done')}>
              <Skull size={11} strokeWidth={2.1} aria-hidden="true" />
              {allSummonsDone ? 'All summons called' : nextSummonLabel}
            </span>
          )}
          {def.regenPctPerSec != null && (
            <span className="ff-boss__hint ff-boss__hint--regen">
              <HeartPulse size={11} strokeWidth={2.1} aria-hidden="true" />
              Regenerates {fmtPct(def.regenPctPerSec, 1)}/s
            </span>
          )}
          {def.healAura && (
            <span className="ff-boss__hint ff-boss__hint--regen">
              <HeartPulse size={11} strokeWidth={2.1} aria-hidden="true" />
              Mends allies {fmtPct(def.healAura.healPctPerSec, 1)}/s
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* WaveBanner                                                          */
/* ------------------------------------------------------------------ */

export interface WaveBannerProps {
  /** Wave to announce; renders nothing when null. */
  wave: number | null;
  /** Change this value to replay the entrance animation for the same wave. */
  playKey?: string | number;
  className?: string;
}

export function WaveBanner({ wave, playKey, className }: WaveBannerProps) {
  if (wave == null) return null;

  const waveDef = getWaveDef(wave);
  const endless = wave > 20;
  const isBoss = waveDef.isBoss;
  const bossUnit = isBoss ? waveDef.groups.find((group) => ENEMIES[group.type].isBoss) : undefined;
  const bossDef = bossUnit ? ENEMIES[bossUnit.type] : null;
  const displayName = displayWaveName(wave, waveDef);
  const kicker = isBoss
    ? `${endless ? 'Endless · ' : ''}Boss wave · ${endless ? `Wave ${wave}` : `Wave ${roman(wave)}`}`
    : endless
      ? `Endless · Wave ${wave}`
      : `Wave ${roman(wave)}`;

  return (
    <div
      key={playKey ?? wave}
      className={cx('ff-banner', isBoss && 'is-boss', endless && 'is-endless', className)}
      role="status"
      aria-live="polite"
      aria-label={`${kicker}: ${displayName}. ${waveDef.subtitle}`}
    >
      <div className="ff-banner__rule" aria-hidden="true">
        <span />
        <i />
        <span />
      </div>
      <div className="ff-banner__crest" aria-hidden="true">
        {bossDef ? <EnemySigil type={bossDef.type} size={76} /> : <FrostfallCrest size={64} />}
      </div>
      <p className="ff-banner__kicker">
        {isBoss ? <Crown size={13} strokeWidth={2.1} aria-hidden="true" /> : <Sparkles size={13} strokeWidth={1.9} aria-hidden="true" />}
        {kicker}
      </p>
      <h2 className="ff-banner__title">{displayName}</h2>
      <p className="ff-banner__sub">{waveDef.subtitle}</p>
      {isBoss && bossDef && <p className="ff-banner__bossline">{bossDef.epithet}</p>}
      <div className="ff-banner__rule ff-banner__rule--bottom" aria-hidden="true">
        <span />
        <i />
        <span />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ToastStack                                                          */
/* ------------------------------------------------------------------ */

export interface HudToast {
  id: string | number;
  message: string;
  /** Optional short headline above the message. */
  title?: string;
  /** `danger` for errors, `frost` for info, `gold` for rewards, `fire` for warnings, `spirit` for omens. */
  tone?: ToastTone;
}

export interface ToastStackProps {
  /** Pass toasts oldest → newest. */
  toasts: HudToast[];
  onDismiss?: (id: string | number) => void;
  /** Default 'newest-first' (newest on top). */
  order?: 'newest-first' | 'oldest-first';
  /** Maximum visible toasts (default 4; 0/undefined-ish shows all). */
  maxVisible?: number;
  className?: string;
}

const TOAST_TONE_ICON: Record<ToastTone, typeof Info> = {
  frost: Info,
  fire: Flame,
  gold: Coins,
  danger: TriangleAlert,
  spirit: Sparkles,
};

export function ToastStack({ toasts, onDismiss, order = 'newest-first', maxVisible = 4, className }: ToastStackProps) {
  if (!toasts.length) return null;
  const limited = maxVisible > 0 ? toasts.slice(-maxVisible) : toasts;
  const ordered = order === 'newest-first' ? [...limited].reverse() : limited;

  return (
    <div className={cx('ff-toast-stack', className)} role="region" aria-label="Game notices">
      {ordered.map((toast) => {
        const tone = toast.tone ?? 'frost';
        const Icon = TOAST_TONE_ICON[tone] ?? Info;
        return (
          <div key={toast.id} className={cx('ff-toast', `ff-toast--${tone}`)} role={tone === 'danger' ? 'alert' : 'status'}>
            <span className="ff-toast__icon" aria-hidden="true">
              <Icon size={15} strokeWidth={2} />
            </span>
            <div className="ff-toast__body">
              {toast.title && <p className="ff-toast__title">{toast.title}</p>}
              <p className="ff-toast__msg">{toast.message}</p>
            </div>
            {onDismiss && (
              <button
                type="button"
                className="ff-toast__x"
                onClick={() => onDismiss(toast.id)}
                aria-label={`Dismiss notice: ${toast.title ?? toast.message}`}
                title="Dismiss"
              >
                <X size={13} strokeWidth={2.2} aria-hidden="true" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* TutorialHint (optional — the shell may use its own CoachCard)       */
/* ------------------------------------------------------------------ */

export interface TutorialStep {
  id: string;
  title: string;
  body: string;
  icon?: 'compass' | 'eye' | 'sparkles' | 'crown' | 'crosshair';
}

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'raise',
    icon: 'compass',
    title: 'Raise the watch',
    body: 'Choose a blueprint from the Tower Blueprints (keys 1–6), then mark open ground beside the road. Towers hit hardest where the road bends.',
  },
  {
    id: 'read',
    icon: 'eye',
    title: 'Read the omens',
    body: 'Wave Intel shows what is coming. Armored foes shrug off arrows; warded foes resist frost and flame. Build for the next wave, not the last one.',
  },
  {
    id: 'storm',
    icon: 'sparkles',
    title: 'Call the storm',
    body: 'Frost Nova, Starfall and Rally the North are bound to Q, W and E. Aim point abilities on the field; right-click or Esc to cancel.',
  },
  {
    id: 'master',
    icon: 'crown',
    title: 'Master the watch',
    body: 'Select any tower to read its true stats, change targeting, or upgrade it. At Tier III choose one of two masteries; selling returns 70% of gold spent.',
  },
];

export interface TutorialHintProps {
  /** Override the built-in onboarding tips. */
  steps?: readonly TutorialStep[];
  /** Controlled 0-based step. Omit for self-managed navigation. */
  step?: number;
  onDismiss?: () => void;
  onComplete?: () => void;
  onStepChange?: (step: number) => void;
  className?: string;
}

const TUTORIAL_ICON: Record<NonNullable<TutorialStep['icon']>, typeof Compass> = {
  compass: Compass,
  eye: Eye,
  sparkles: Sparkles,
  crown: Crown,
  crosshair: Crosshair,
};

export function TutorialHint({ steps = TUTORIAL_STEPS, step, onDismiss, onComplete, onStepChange, className }: TutorialHintProps) {
  const uid = useId();
  const source = steps.length > 0 ? steps : TUTORIAL_STEPS;
  const [internalStep, setInternalStep] = useState(0);
  const index = Math.max(0, Math.min(source.length - 1, step ?? internalStep));
  const current = source[index];
  const last = index === source.length - 1;
  const Icon = TUTORIAL_ICON[current.icon ?? 'compass'] ?? Compass;

  const goTo = (next: number) => {
    const clamped = Math.max(0, Math.min(source.length - 1, next));
    if (step === undefined) setInternalStep(clamped);
    onStepChange?.(clamped);
  };

  const advance = () => {
    if (last) {
      (onComplete ?? onDismiss)?.();
    } else {
      goTo(index + 1);
    }
  };

  return (
    <aside className={cx('ff-panel', 'ff-tutorial', className)} role="region" aria-label="First watch tutorial">
      <div className="ff-tutorial__head">
        <span className="ff-tutorial__crest" aria-hidden="true">
          <Icon size={16} strokeWidth={1.9} />
        </span>
        <div className="ff-tutorial__heading">
          <p className="ff-eyebrow">The First Watch</p>
          <p className="ff-tutorial__count">
            Step {index + 1} <span>of {source.length}</span>
          </p>
        </div>
        {onDismiss && (
          <button type="button" className="ff-tutorial__x" onClick={onDismiss} aria-label="Dismiss tutorial" title="Dismiss">
            <X size={14} strokeWidth={2.1} aria-hidden="true" />
          </button>
        )}
      </div>

      <div key={current.id} className="ff-tutorial__content" aria-live="polite" id={`${uid}-content`}>
        <h3 className="ff-tutorial__title">{current.title}</h3>
        <p className="ff-tutorial__body">{current.body}</p>
      </div>

      <div className="ff-tutorial__foot">
        <div className="ff-tutorial__dots" aria-hidden="true">
          {source.map((item, i) => (
            <span key={item.id} className={cx(i === index && 'is-current', i < index && 'is-done')} />
          ))}
        </div>
        <div className="ff-tutorial__actions">
          {!last && onDismiss && (
            <button type="button" className="ff-tutorial__skip" onClick={onDismiss}>
              Skip
            </button>
          )}
          {index > 0 && (
            <button type="button" className="ff-tutorial__back" onClick={() => goTo(index - 1)} aria-label="Previous tip" title="Previous tip">
              <ChevronLeft size={14} strokeWidth={2.2} aria-hidden="true" />
            </button>
          )}
          <button type="button" className="ff-tutorial__next" onClick={advance}>
            {last ? 'Begin the watch' : 'Next'}
            {last ? <Check size={13} strokeWidth={2.4} aria-hidden="true" /> : <ChevronRight size={13} strokeWidth={2.4} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* GameSidebar — optional convenience composition                      */
/* ------------------------------------------------------------------ */

export interface GameSidebarProps {
  state: GameState;
  placingType: TowerType | null;
  selectedTower: Tower | null;
  /** Passing `getTowerStats(state, selectedTower)` keeps buffs accurate. */
  selectedTowerStats?: EffectiveTowerStats;
  onSelectTowerType: (type: TowerType) => void;
  onUpgrade?: (towerId: number, mastery?: MasteryId) => void;
  onSell?: (towerId: number) => void;
  onSetTargeting?: (towerId: number, mode: TargetingMode) => void;
  onCloseInspector?: () => void;
  onCallWave?: () => void;
  callWaveDisabled?: boolean;
  /** Defaults to true when state.phase is victory/defeat. */
  shopDisabled?: boolean;
  shopDisabledReason?: string;
  /** Defaults to true when state.phase is victory/defeat. */
  inspectorDisabled?: boolean;
  className?: string;
}

export function GameSidebar({
  state,
  placingType,
  selectedTower,
  selectedTowerStats,
  onSelectTowerType,
  onUpgrade,
  onSell,
  onSetTargeting,
  onCloseInspector,
  onCallWave,
  callWaveDisabled = false,
  shopDisabled,
  shopDisabledReason,
  inspectorDisabled,
  className,
}: GameSidebarProps) {
  const phaseLocked = !isActivePhase(state);
  const shopLocked = shopDisabled ?? phaseLocked;
  const inspectorLocked = inspectorDisabled ?? phaseLocked;

  return (
    <div className={cx('ff-side', className)} role="region" aria-label="Tower command">
      <div className="ff-side__scroll">
        {selectedTower ? (
          <TowerInspector
            tower={selectedTower}
            stats={selectedTowerStats}
            gold={state.gold}
            onUpgrade={onUpgrade}
            onSell={onSell}
            onSetTargeting={onSetTargeting}
            onClose={onCloseInspector}
            disabled={inspectorLocked}
          />
        ) : (
          <TowerShop
            gold={state.gold}
            selected={placingType}
            onSelect={onSelectTowerType}
            disabled={shopLocked}
            disabledReason={shopDisabledReason}
          />
        )}
        <WaveIntel state={state} onCallWave={onCallWave} callWaveDisabled={callWaveDisabled} />
      </div>
    </div>
  );
}
