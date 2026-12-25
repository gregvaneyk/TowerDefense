/**
 * Frostfall — audio contracts.
 *
 * Public types for the procedural WebAudio layer. Nothing in this file touches
 * the DOM or creates an AudioContext, so it is safe to import in tests/SSR.
 */

import type { GameEvent } from '../game/types';

export type { GameEvent };

/* -------------------------------------------------------------------------- */
/* Music                                                                      */
/* -------------------------------------------------------------------------- */

export type MusicMode = 'menu' | 'campaign' | 'battle' | 'boss' | 'victory' | 'defeat';

export const MUSIC_MODES: readonly MusicMode[] = ['menu', 'campaign', 'battle', 'boss', 'victory', 'defeat'];

/** Human-readable mood notes for each score (also documented in docs/AUDIO_NOTES.md). */
export const MUSIC_MODE_INFO: Readonly<Record<MusicMode, { title: string; mood: string }>> = {
  menu: { title: 'The Long Watch', mood: 'Haunting low drone, glassy bells, sparse lyre, distant choir and wind.' },
  campaign: { title: 'Choose Your Vigil', mood: 'Anticipatory lyre arpeggios, gentle frame drum, choir and a distant horn call.' },
  battle: { title: 'The Watch Holds', mood: 'Low war drums, cello ostinato and restrained pulse, with a horn theme in the second half.' },
  boss: { title: 'The Hollow Crown', mood: 'Heavier drums, low brass swells, dissonant choir and a fast 16th-note ostinato.' },
  victory: { title: 'Dawn Over the Bastion', mood: 'Warm D-major resolution: harp, horn theme, bells and choir.' },
  defeat: { title: 'The Light Fails', mood: 'Slow descending string lament over a cold drone and funeral drum.' },
};

/* -------------------------------------------------------------------------- */
/* SFX names                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Canonical {@link SfxName} values. `playSfx` accepts these plus the friendly
 * aliases in {@link SFX_ALIASES} (for example `'click'` or `'placement'`).
 */
export const SFX_NAMES = [
  // UI
  'uiClick',
  'uiHover',
  'uiConfirm',
  'uiBack',
  'uiError',
  'uiToggle',
  // Build & economy
  'towerPlace',
  'towerUpgrade',
  'towerSell',
  'coin',
  // Towers
  'arrowShot',
  'arrowCrit',
  'mortarLaunch',
  'mortarExplosion',
  'frostCast',
  'frostChill',
  'lightningChain',
  'hexCast',
  'hexPoison',
  // Enemies
  'enemyDeath',
  'enemyDeathHeavy',
  'enemyLeak',
  'lifeLost',
  'bossDeath',
  // Waves & bosses
  'waveHorn',
  'waveClear',
  'bossRoar',
  'bossEnrage',
  'bossSummon',
  // Abilities
  'abilityNova',
  'abilityStarfallCast',
  'abilityStarfallImpact',
  'abilityRally',
  // Stingers
  'victoryStinger',
  'defeatStinger',
] as const;

export type CanonicalSfxName = (typeof SFX_NAMES)[number];

/**
 * Friendly aliases accepted by `playSfx` / `handleGameEvents` consumers.
 * Aliases never collide with canonical names.
 */
export const SFX_ALIASES = {
  click: 'uiClick',
  hover: 'uiHover',
  confirm: 'uiConfirm',
  back: 'uiBack',
  error: 'uiError',
  toggle: 'uiToggle',
  placement: 'towerPlace',
  place: 'towerPlace',
  upgrade: 'towerUpgrade',
  sell: 'towerSell',
  gold: 'coin',
  arrow: 'arrowShot',
  crit: 'arrowCrit',
  mortar: 'mortarLaunch',
  explosion: 'mortarExplosion',
  frost: 'frostCast',
  chill: 'frostChill',
  lightning: 'lightningChain',
  hex: 'hexCast',
  poison: 'hexPoison',
  death: 'enemyDeath',
  heavyDeath: 'enemyDeathHeavy',
  leak: 'enemyLeak',
  life: 'lifeLost',
  wave: 'waveHorn',
  horn: 'waveHorn',
  roar: 'bossRoar',
  enrage: 'bossEnrage',
  summon: 'bossSummon',
  nova: 'abilityNova',
  starfall: 'abilityStarfallCast',
  starfallCast: 'abilityStarfallCast',
  starfallImpact: 'abilityStarfallImpact',
  rally: 'abilityRally',
  victory: 'victoryStinger',
  defeat: 'defeatStinger',
} as const satisfies Record<string, CanonicalSfxName>;

export type SfxAlias = keyof typeof SFX_ALIASES;

/** Every name accepted by `playSfx`. Canonical names first, then aliases. */
export type SfxName = CanonicalSfxName | SfxAlias;

/** Back-compat / convenience: canonical -> canonical, alias -> canonical. */
export const SFX_NAME_ALIASES: Readonly<Record<SfxAlias, CanonicalSfxName>> = SFX_ALIASES;

const CANONICAL_SFX_SET: ReadonlySet<string> = new Set<string>(SFX_NAMES);

/** Resolve any accepted name (or an unknown runtime string) to a canonical SFX. */
export function resolveSfxName(name: string | null | undefined): CanonicalSfxName | null {
  if (typeof name !== 'string') return null;
  if (CANONICAL_SFX_SET.has(name)) return name as CanonicalSfxName;
  if (Object.prototype.hasOwnProperty.call(SFX_ALIASES, name)) {
    return (SFX_ALIASES as Record<string, CanonicalSfxName>)[name];
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/* Event mapping                                                              */
/* -------------------------------------------------------------------------- */

/**
 * A single sound cue derived from a GameEvent. Delayed cues are played by the
 * engine after `delayMs` milliseconds (used for mortar impact / frost / hex
 * secondary layers so a tower shot reads as "launch -> impact").
 */
export interface SfxCue {
  name: CanonicalSfxName;
  /** Milliseconds after the event before the cue is voiced. */
  delayMs?: number;
  /** Linear gain multiplier around the voice's designed level (1 = nominal). */
  gain?: number;
  /** Playback-rate / pitch multiplier (1 = nominal). */
  pitch?: number;
}

/** Coarse priority class used by the concurrency guard and combat budget. */
export type SfxPriority = 'ui' | 'combat' | 'critical';

/* -------------------------------------------------------------------------- */
/* Engine                                                                     */
/* -------------------------------------------------------------------------- */

/** Optional diagnostics (useful for QA and in-game audio visualisers). */
export interface AudioDiagnostics {
  /** Current AudioContext state, or 'none' before unlock / after dispose. */
  contextState: AudioContextState | 'none';
  unlocked: boolean;
  /** Mode currently sounding (or fading out), if any. */
  musicMode: MusicMode | null;
  /** Mode requested via playMusic that will start once audio unlocks. */
  desiredMusicMode: MusicMode | null;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  /** Number of SFX voices currently considered active. */
  activeSfxVoices: number;
  sfxPlayed: number;
  sfxThrottled: number;
  sfxDropped: number;
}

/** Master output measurement from the engine's final analyser (0..1). */
export interface OutputLevel {
  peak: number;
  rms: number;
}

/**
 * The audio contract from docs/ARCHITECTURE.md, plus additive diagnostics.
 * Use the exported `audio` singleton; do not construct an engine yourself.
 */
export interface AudioEngine {
  /**
   * Create/resume the AudioContext. Call from a user gesture (pointerdown,
   * keydown, click) as early as possible. Idempotent and never throws.
   * If `playMusic` was called before unlock, the requested mode starts here.
   */
  unlock(): Promise<void>;
  /** Crossfade to a music mode. Before unlock the request is remembered. */
  playMusic(mode: MusicMode): void;
  /** Fade out and stop the current music (cancels a pending pre-unlock request too). */
  stopMusic(): void;
  /** Set the music bus level, 0..1 (UI slider 0..100 should be divided by 100). */
  setMusicVolume(volume: number): void;
  /** Set the SFX bus level, 0..1 (UI slider 0..100 should be divided by 100). */
  setSfxVolume(volume: number): void;
  /** Mute/unmute the whole master bus. The current music keeps its place. */
  setMuted(muted: boolean): void;
  /** Map a drained batch of engine events to throttled, varied SFX + music-agnostic cues. */
  handleGameEvents(events: GameEvent[]): void;
  /** Play a one-shot UI/combat sound by canonical name or alias. Throttled; no-op before unlock. */
  playSfx(name: SfxName): void;
  /** Tear down all audio. Safe to call repeatedly; engine can be unlocked again afterwards. */
  dispose(): void;

  /* ---- Optional diagnostics (not required by the integration contract) ---- */
  /** True when an AudioContext exists and is running. */
  isUnlocked(): boolean;
  /** The mode actually sounding now (null when silent / fading only). */
  getMusicMode(): MusicMode | null;
  /** Peak/RMS (0..1) measured at the master output over the latest analyser frame. */
  getOutputLevel(): OutputLevel;
  /** Snapshot of internal state for QA and debugging. */
  getDiagnostics(): AudioDiagnostics;
}

/* -------------------------------------------------------------------------- */
/* Defaults                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Recommended default levels, 0..1. These mirror src/state/storage.ts defaults
 * (music 62/100, sfx 72/100, unmuted) divided by 100.
 */
export const AUDIO_DEFAULTS = {
  musicVolume: 0.62,
  sfxVolume: 0.72,
  muted: false,
} as const;
