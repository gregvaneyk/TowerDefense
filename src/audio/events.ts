/**
 * Frostfall — GameEvent -> SFX mapping and throttling.
 *
 * `mapGameEvent` is a pure function (unit tested). `SfxThrottle` limits
 * identical cues to a per-sound minimum gap and puts a budget on combat cues
 * per short window so a 100-enemy wave cannot flood the mix. UI, wave, boss
 * and ability cues are exempt from the combat budget but still gap-throttled.
 */

import type { EnemyType, GameEvent } from '../game/types';
import type { CanonicalSfxName, SfxCue, SfxPriority } from './types';

/* -------------------------------------------------------------------------- */
/* Tuning constants                                                           */
/* -------------------------------------------------------------------------- */

/** Delay between mortar launch and the impact boom (matches the shell's flight). */
export const MORTAR_FLIGHT_MS = 550;
/** Secondary frost "air freezing" layer after a frost bolt. */
export const FROST_CHILL_DELAY_MS = 110;
/** Secondary poison fizz after a hex bolt. */
export const HEX_POISON_DELAY_MS = 120;
/** Coin sparkle after a wave-clear / sell chime. */
export const COIN_DELAY_MS = 140;
export const SELL_COIN_DELAY_MS = 80;

/** Maximum number of combat cues allowed to start inside one budget window. */
export const COMBAT_BUDGET = { windowMs: 100, max: 5 } as const;

/** Hard-ish cap on concurrently tracked non-UI SFX voices (engine guard). */
export const MAX_CONCURRENT_SFX = 24;

/** Priority class for every canonical SFX. */
export const SFX_PRIORITY: Readonly<Record<CanonicalSfxName, SfxPriority>> = {
  // UI & direct player actions — always allowed (still gap throttled).
  uiClick: 'ui',
  uiHover: 'ui',
  uiConfirm: 'ui',
  uiBack: 'ui',
  uiError: 'ui',
  uiToggle: 'ui',
  towerPlace: 'ui',
  towerUpgrade: 'ui',
  towerSell: 'ui',
  coin: 'ui',
  // Continuous combat chatter — subject to the global combat budget.
  arrowShot: 'combat',
  arrowCrit: 'combat',
  mortarLaunch: 'combat',
  mortarExplosion: 'combat',
  frostCast: 'combat',
  frostChill: 'combat',
  lightningChain: 'combat',
  hexCast: 'combat',
  hexPoison: 'combat',
  enemyDeath: 'combat',
  enemyDeathHeavy: 'combat',
  // Important events — gap throttled only.
  enemyLeak: 'critical',
  lifeLost: 'critical',
  bossDeath: 'critical',
  waveHorn: 'critical',
  waveClear: 'critical',
  bossRoar: 'critical',
  bossEnrage: 'critical',
  bossSummon: 'critical',
  abilityNova: 'critical',
  abilityStarfallCast: 'critical',
  abilityStarfallImpact: 'critical',
  abilityRally: 'critical',
  victoryStinger: 'critical',
  defeatStinger: 'critical',
};

/**
 * Minimum spacing between two starts of the same SFX, in milliseconds.
 * Tuned so a busy 100-enemy wave stays musical: at most ~12 arrows/s,
 * ~17 satisfying death ticks/s, ~8 lightning cracks/s, etc., before the
 * global combat budget and concurrency limit trim further.
 */
export const SFX_MIN_GAP_MS: Readonly<Record<CanonicalSfxName, number>> = {
  uiClick: 45,
  uiHover: 55,
  uiConfirm: 110,
  uiBack: 70,
  uiError: 240,
  uiToggle: 60,
  towerPlace: 80,
  towerUpgrade: 90,
  towerSell: 90,
  coin: 70,
  arrowShot: 80,
  arrowCrit: 100,
  mortarLaunch: 120,
  mortarExplosion: 120,
  frostCast: 105,
  frostChill: 120,
  lightningChain: 120,
  hexCast: 110,
  hexPoison: 130,
  enemyDeath: 58,
  enemyDeathHeavy: 95,
  enemyLeak: 110,
  lifeLost: 220,
  bossDeath: 400,
  waveHorn: 350,
  waveClear: 350,
  bossRoar: 500,
  bossEnrage: 500,
  bossSummon: 350,
  abilityNova: 250,
  abilityStarfallCast: 250,
  abilityStarfallImpact: 200,
  abilityRally: 350,
  victoryStinger: 900,
  defeatStinger: 900,
};

export function sfxPriority(name: CanonicalSfxName): SfxPriority {
  return SFX_PRIORITY[name] ?? 'combat';
}

/* -------------------------------------------------------------------------- */
/* Per-enemy death colour                                                     */
/* -------------------------------------------------------------------------- */

interface DeathVoice {
  name: CanonicalSfxName;
  pitch: number;
  gain: number;
}

const ENEMY_DEATH_VOICE: Readonly<Partial<Record<EnemyType, DeathVoice>>> = {
  thrall: { name: 'enemyDeath', pitch: 1.0, gain: 0.9 },
  ghoul: { name: 'enemyDeath', pitch: 1.12, gain: 0.82 },
  acolyte: { name: 'enemyDeath', pitch: 1.06, gain: 0.86 },
  wraith: { name: 'enemyDeath', pitch: 1.24, gain: 0.72 },
  golem: { name: 'enemyDeathHeavy', pitch: 0.86, gain: 1.0 },
  dreadknight: { name: 'enemyDeathHeavy', pitch: 0.94, gain: 0.94 },
};

/* -------------------------------------------------------------------------- */
/* Event mapping                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Map one engine GameEvent to zero or more SFX cues. Pure and defensive:
 * unknown event types return an empty list.
 *
 * Deliberately silent events:
 *  - `enemyDamaged` (including DoT ticks): would fire dozens of times per
 *    second; damage feedback is visual. `arrowCrit` is voiced from towerShot's
 *    crit flag instead.
 *  - `enemySpawn` for non-bosses: spawn spam is visual only.
 *  - `abilityImpact` for nova/rally: their sound is played on abilityCast.
 *  - `towerShot` for ward towers: they never fire.
 */
export function mapGameEvent(event: GameEvent): SfxCue[] {
  if (!event || typeof event !== 'object') return [];

  switch (event.type) {
    case 'waveStart':
      return [{ name: 'waveHorn' }];

    case 'waveClear':
      return [
        { name: 'waveClear' },
        { name: 'coin', delayMs: COIN_DELAY_MS, gain: 0.55 },
      ];

    case 'victory':
      return [{ name: 'victoryStinger' }];

    case 'defeat':
      return [{ name: 'defeatStinger' }];

    case 'enemySpawn':
      return event.isBoss ? [{ name: 'bossRoar' }] : [];

    case 'enemyDamaged':
      return [];

    case 'enemyDied': {
      if (event.isBoss) return [{ name: 'bossDeath', gain: 1 }];
      const voice = ENEMY_DEATH_VOICE[event.enemyType];
      if (voice) return [{ name: voice.name, pitch: voice.pitch, gain: voice.gain }];
      // Unknown / boss-class enemy that is not flagged as a boss: still make a heavy thud.
      return [{ name: 'enemyDeathHeavy', pitch: 0.9, gain: 0.9 }];
    }

    case 'enemyLeaked': {
      const leak = typeof event.leak === 'number' && Number.isFinite(event.leak) ? event.leak : 1;
      return [{ name: 'enemyLeak', gain: Math.min(1.3, 0.82 + 0.08 * Math.max(0, leak)) }];
    }

    case 'towerShot': {
      switch (event.towerType) {
        case 'ranger':
          return [{ name: event.crit ? 'arrowCrit' : 'arrowShot' }];
        case 'mortar':
          return [
            { name: 'mortarLaunch' },
            { name: 'mortarExplosion', delayMs: MORTAR_FLIGHT_MS },
          ];
        case 'frost':
          return [
            { name: 'frostCast', gain: 0.9 },
            { name: 'frostChill', delayMs: FROST_CHILL_DELAY_MS, gain: 0.55 },
          ];
        case 'storm': {
          const hops = Array.isArray(event.targetIds) ? event.targetIds.length : 1;
          return [{ name: 'lightningChain', gain: Math.min(1.08, 0.82 + 0.06 * Math.min(4, Math.max(1, hops))) }];
        }
        case 'hex':
          return [
            { name: 'hexCast', gain: 0.9 },
            { name: 'hexPoison', delayMs: HEX_POISON_DELAY_MS, gain: 0.55 },
          ];
        case 'ward':
        default:
          return [];
      }
    }

    case 'towerPlaced':
      return [{ name: 'towerPlace' }];

    case 'towerUpgraded':
      return [{ name: 'towerUpgrade' }];

    case 'towerSold':
      return [
        { name: 'towerSell' },
        { name: 'coin', delayMs: SELL_COIN_DELAY_MS, gain: 0.5 },
      ];

    case 'abilityCast': {
      switch (event.abilityId) {
        case 'nova':
          return [{ name: 'abilityNova' }];
        case 'starfall':
          return [{ name: 'abilityStarfallCast' }];
        case 'rally':
          return [{ name: 'abilityRally' }];
        default:
          return [];
      }
    }

    case 'abilityImpact':
      // Starfall has a cast (charge) and an impact; nova is voiced at cast time.
      return event.abilityId === 'starfall' ? [{ name: 'abilityStarfallImpact' }] : [];

    case 'bossSummon':
      return [{ name: 'bossSummon' }];

    case 'bossEnrage':
      return [{ name: 'bossEnrage' }];

    case 'error':
      return [{ name: 'uiError' }];

    default:
      return [];
  }
}

/* -------------------------------------------------------------------------- */
/* Throttle                                                                   */
/* -------------------------------------------------------------------------- */

export type ThrottleReason = 'gap' | 'budget';

export interface ThrottleResult {
  allowed: boolean;
  reason?: ThrottleReason;
}

export interface ThrottleOptions {
  /** Override per-SFX minimum gaps (ms). */
  minGapMs?: Partial<Record<CanonicalSfxName, number>>;
  /** Combat budget window in ms (default 100). */
  combatWindowMs?: number;
  /** Max combat cue starts per window (default 5). */
  combatBudget?: number;
}

/**
 * Sliding-window throttle for SFX starts. Pure logic with an injected clock
 * (`now` passed to `tryAcquire`), so it is unit-testable without WebAudio.
 */
export class SfxThrottle {
  private readonly last = new Map<CanonicalSfxName, number>();
  private combatStarts: number[] = [];
  private readonly minGap: Record<CanonicalSfxName, number>;
  private readonly windowMs: number;
  private readonly budget: number;

  constructor(options: ThrottleOptions = {}) {
    this.minGap = { ...SFX_MIN_GAP_MS, ...(options.minGapMs ?? {}) };
    this.windowMs = Math.max(1, options.combatWindowMs ?? COMBAT_BUDGET.windowMs);
    this.budget = Math.max(1, options.combatBudget ?? COMBAT_BUDGET.max);
  }

  /** Forget every recorded start (used on dispose). */
  reset(): void {
    this.last.clear();
    this.combatStarts = [];
  }

  /**
   * Attempt to claim a voice for `name` at time `now` (ms, monotonic).
   * Records the start only when allowed, so a blocked cue never delays the
   * next eligible one.
   */
  tryAcquire(name: CanonicalSfxName, now: number, priority: SfxPriority = sfxPriority(name)): ThrottleResult {
    const gap = this.minGap[name] ?? 80;
    const previous = this.last.get(name);
    if (previous !== undefined && now - previous < gap) return { allowed: false, reason: 'gap' };

    if (priority === 'combat') {
      // Drop stamps that have slid out of the window.
      let drop = 0;
      while (drop < this.combatStarts.length && now - this.combatStarts[drop] >= this.windowMs) drop++;
      if (drop > 0) this.combatStarts.splice(0, drop);
      if (this.combatStarts.length >= this.budget) return { allowed: false, reason: 'budget' };
      this.combatStarts.push(now);
    }

    this.last.set(name, now);
    return { allowed: true };
  }
}
