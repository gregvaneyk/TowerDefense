/**
 * Frostfall — audio logic tests (pure logic + Node no-op safety).
 *
 * These tests never need a browser: they cover note maths, event mapping,
 * throttling, the public type tables and the engine's guaranteed graceful
 * no-op when AudioContext is unavailable.
 */

import { describe, expect, it } from 'vitest';
import {
  COMBAT_BUDGET,
  MORTAR_FLIGHT_MS,
  SFX_MIN_GAP_MS,
  SFX_PRIORITY,
  SfxThrottle,
  mapGameEvent,
  sfxPriority,
} from './events';
import {
  AUDIO_DEFAULTS,
  MUSIC_MODES,
  SFX_ALIASES,
  SFX_NAMES,
  resolveSfxName,
  type CanonicalSfxName,
  type GameEvent,
  type SfxName,
} from './types';
import { MUSIC_SCORE_META } from './music';
import { coerceUnitVolume, midiToHz, mulberry32, noteToMidi } from './dsp';
import { audio, createAudioEngine } from './index';

/* -------------------------------------------------------------------------- */
/* DSP helpers                                                                */
/* -------------------------------------------------------------------------- */

describe('dsp helpers', () => {
  it('converts note names and MIDI numbers to frequencies', () => {
    expect(noteToMidi('A4')).toBe(69);
    expect(noteToMidi('C4')).toBe(60);
    expect(noteToMidi('C-1')).toBe(0);
    expect(noteToMidi('F#3')).toBe(54);
    expect(noteToMidi('Bb2')).toBe(46);
    expect(noteToMidi('Eb5')).toBe(75);
    expect(noteToMidi('Ab1')).toBe(32);
    expect(noteToMidi(69)).toBe(69);
    expect(noteToMidi('not-a-note')).toBe(60);
    expect(midiToHz(69)).toBeCloseTo(440, 6);
    expect(midiToHz(81)).toBeCloseTo(880, 6);
    expect(midiToHz(57)).toBeCloseTo(220, 6);
  });

  it('coerces volume values to 0..1 and rejects junk', () => {
    expect(coerceUnitVolume(0.5)).toBe(0.5);
    expect(coerceUnitVolume(-3)).toBe(0);
    expect(coerceUnitVolume(42)).toBe(1);
    expect(coerceUnitVolume(0)).toBe(0);
    expect(coerceUnitVolume(Number.NaN)).toBeNull();
    expect(coerceUnitVolume(Number.POSITIVE_INFINITY)).toBeNull();
    expect(coerceUnitVolume('0.5')).toBeNull();
    expect(coerceUnitVolume(null)).toBeNull();
  });

  it('produces deterministic pseudo-random sequences', () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    const seqA = [a(), a(), a()];
    const seqB = [b(), b(), b()];
    expect(seqA).toEqual(seqB);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

/* -------------------------------------------------------------------------- */
/* Name tables                                                                */
/* -------------------------------------------------------------------------- */

describe('SfxName tables', () => {
  it('has a canonical list, aliases and complete tuning tables', () => {
    expect(SFX_NAMES.length).toBeGreaterThanOrEqual(30);
    expect(new Set(SFX_NAMES).size).toBe(SFX_NAMES.length);
    for (const name of SFX_NAMES) {
      expect(SFX_MIN_GAP_MS[name]).toBeGreaterThan(0);
      expect(SFX_PRIORITY[name]).toBeTruthy();
      expect(sfxPriority(name)).toBe(SFX_PRIORITY[name]);
    }
    // Aliases never shadow a canonical name and always resolve to a real SFX.
    for (const [alias, target] of Object.entries(SFX_ALIASES)) {
      expect(SFX_NAMES as readonly string[]).not.toContain(alias);
      expect(SFX_NAMES as readonly string[]).toContain(target);
      expect(resolveSfxName(alias)).toBe(target);
    }
  });

  it('resolves canonical names, aliases and rejects unknown names', () => {
    expect(resolveSfxName('uiClick')).toBe('uiClick');
    expect(resolveSfxName('click')).toBe('uiClick');
    expect(resolveSfxName('placement')).toBe('towerPlace');
    expect(resolveSfxName('upgrade')).toBe('towerUpgrade');
    expect(resolveSfxName('sell')).toBe('towerSell');
    expect(resolveSfxName('error')).toBe('uiError');
    expect(resolveSfxName('arrow')).toBe('arrowShot');
    expect(resolveSfxName('explosion')).toBe('mortarExplosion');
    expect(resolveSfxName('lightning')).toBe('lightningChain');
    expect(resolveSfxName('nova')).toBe('abilityNova');
    expect(resolveSfxName('rally')).toBe('abilityRally');
    expect(resolveSfxName('victory')).toBe('victoryStinger');
    expect(resolveSfxName('defeat')).toBe('defeatStinger');
    expect(resolveSfxName('doesNotExist')).toBeNull();
    expect(resolveSfxName('')).toBeNull();
    expect(resolveSfxName(null)).toBeNull();
    expect(resolveSfxName(undefined)).toBeNull();
    expect(resolveSfxName('constructor')).toBeNull();
  });

  it('exposes the required SFX coverage from the mission brief', () => {
    const required: SfxName[] = [
      'uiClick', 'uiHover', 'uiConfirm', 'uiBack', 'uiError',
      'towerPlace', 'towerUpgrade', 'towerSell',
      'arrowShot', 'mortarLaunch', 'mortarExplosion', 'frostCast', 'frostChill',
      'lightningChain', 'hexCast', 'hexPoison', 'enemyDeath', 'bossDeath',
      'enemyLeak', 'lifeLost', 'waveHorn', 'bossRoar',
      'abilityNova', 'abilityStarfallCast', 'abilityStarfallImpact', 'abilityRally',
      'coin', 'victoryStinger', 'defeatStinger',
    ];
    for (const name of required) expect(SFX_NAMES as readonly string[]).toContain(name);
  });

  it('has all six music modes with positive loops and D-minor/dark or D-major moods', () => {
    expect(MUSIC_MODES).toEqual(['menu', 'campaign', 'battle', 'boss', 'victory', 'defeat']);
    const bpms = MUSIC_MODES.map((mode) => MUSIC_SCORE_META[mode].bpm);
    expect(bpms).toEqual([54, 72, 100, 126, 76, 52]);
    for (const mode of MUSIC_MODES) {
      const meta = MUSIC_SCORE_META[mode];
      expect(meta.beatsPerBar).toBe(4);
      expect(meta.barsPerLoop).toBeGreaterThanOrEqual(8);
      expect(meta.loopSeconds).toBeGreaterThan(20);
      expect(MUSIC_SCORE_META[mode]).toBeTruthy();
    }
    // Battle and boss are longer 16-bar loops; boss is the fastest tempo, defeat the slowest.
    expect(MUSIC_SCORE_META.battle.barsPerLoop).toBe(16);
    expect(MUSIC_SCORE_META.boss.barsPerLoop).toBe(16);
    expect(MUSIC_SCORE_META.boss.bpm).toBeGreaterThan(MUSIC_SCORE_META.battle.bpm);
    expect(MUSIC_SCORE_META.defeat.bpm).toBeLessThan(MUSIC_SCORE_META.menu.bpm);
  });

  it('documents recommended defaults matching the storage defaults', () => {
    expect(AUDIO_DEFAULTS.musicVolume).toBeCloseTo(0.62, 5);
    expect(AUDIO_DEFAULTS.sfxVolume).toBeCloseTo(0.72, 5);
    expect(AUDIO_DEFAULTS.muted).toBe(false);
  });
});

/* -------------------------------------------------------------------------- */
/* Event mapping                                                              */
/* -------------------------------------------------------------------------- */

const ENEMY_DEATH_TYPES = ['thrall', 'ghoul', 'acolyte', 'golem', 'wraith', 'dreadknight'] as const;

describe('mapGameEvent', () => {
  it('maps wave, victory, defeat and error events', () => {
    expect(mapGameEvent({ type: 'waveStart', wave: 5, name: 'The Gravewarden' })).toEqual([{ name: 'waveHorn' }]);
    const clear = mapGameEvent({ type: 'waveClear', wave: 3, bonus: 46 });
    expect(clear.map((cue) => cue.name)).toEqual(['waveClear', 'coin']);
    expect(mapGameEvent({ type: 'victory', wave: 20, score: 12345 }).map((c) => c.name)).toEqual(['victoryStinger']);
    expect(mapGameEvent({ type: 'defeat', wave: 14 }).map((c) => c.name)).toEqual(['defeatStinger']);
    expect(mapGameEvent({ type: 'error', message: 'Not enough gold' }).map((c) => c.name)).toEqual(['uiError']);
  });

  it('maps tower shots per family, including delayed secondary layers', () => {
    const base = { type: 'towerShot' as const, towerId: 1, mastery: null, x: 0, y: 0, targetIds: [1], targetX: 0, targetY: 0, school: 'physical' as const, splashRadius: 0, crit: false };
    expect(mapGameEvent({ ...base, towerType: 'ranger', crit: false }).map((c) => c.name)).toEqual(['arrowShot']);
    expect(mapGameEvent({ ...base, towerType: 'ranger', crit: true }).map((c) => c.name)).toEqual(['arrowCrit']);

    const mortar = mapGameEvent({ ...base, towerType: 'mortar', school: 'magic' });
    expect(mortar.map((c) => c.name)).toEqual(['mortarLaunch', 'mortarExplosion']);
    expect(mortar[1].delayMs).toBe(MORTAR_FLIGHT_MS);
    expect(mortar[1].delayMs).toBeGreaterThan(300);

    const frost = mapGameEvent({ ...base, towerType: 'frost', school: 'magic' });
    expect(frost.map((c) => c.name)).toEqual(['frostCast', 'frostChill']);
    expect(frost[1].delayMs).toBeGreaterThan(0);

    expect(mapGameEvent({ ...base, towerType: 'storm', school: 'magic', targetIds: [1, 2, 3, 4] }).map((c) => c.name)).toEqual(['lightningChain']);
    // More chain hops = slightly more presence.
    const one = mapGameEvent({ ...base, towerType: 'storm', school: 'magic', targetIds: [1] })[0];
    const four = mapGameEvent({ ...base, towerType: 'storm', school: 'magic', targetIds: [1, 2, 3, 4] })[0];
    expect(four.gain ?? 1).toBeGreaterThan(one.gain ?? 1);

    const hex = mapGameEvent({ ...base, towerType: 'hex', school: 'magic' });
    expect(hex.map((c) => c.name)).toEqual(['hexCast', 'hexPoison']);
    expect(mapGameEvent({ ...base, towerType: 'ward', school: 'magic' })).toEqual([]);
  });

  it('maps enemy deaths: type colour, heavy units and bosses', () => {
    for (const enemyType of ENEMY_DEATH_TYPES) {
      const cues = mapGameEvent({ type: 'enemyDied', id: 1, enemyType, x: 0, y: 0, bounty: 6, isBoss: false });
      expect(cues.length).toBe(1);
      expect(SFX_NAMES).toContain(cues[0].name);
      expect(cues[0].name === 'enemyDeath' || cues[0].name === 'enemyDeathHeavy').toBe(true);
    }
    expect(mapGameEvent({ type: 'enemyDied', id: 1, enemyType: 'golem', x: 0, y: 0, bounty: 22, isBoss: false })[0].name).toBe('enemyDeathHeavy');
    expect(mapGameEvent({ type: 'enemyDied', id: 1, enemyType: 'dreadknight', x: 0, y: 0, bounty: 22, isBoss: false })[0].name).toBe('enemyDeathHeavy');
    expect(mapGameEvent({ type: 'enemyDied', id: 1, enemyType: 'thrall', x: 0, y: 0, bounty: 6, isBoss: false })[0].name).toBe('enemyDeath');

    const thrall = mapGameEvent({ type: 'enemyDied', id: 1, enemyType: 'thrall', x: 0, y: 0, bounty: 6, isBoss: false })[0];
    const wraith = mapGameEvent({ type: 'enemyDied', id: 2, enemyType: 'wraith', x: 0, y: 0, bounty: 11, isBoss: false })[0];
    expect(wraith.name).toBe('enemyDeath');
    expect(wraith.pitch).not.toBe(thrall.pitch);

    // Bosses always use bossDeath, never the regular death cue.
    for (const boss of ['gravewarden', 'boneTyrant', 'paleMatriarch', 'hollowKing'] as const) {
      const cues = mapGameEvent({ type: 'enemyDied', id: 9, enemyType: boss, x: 0, y: 0, bounty: 900, isBoss: true });
      expect(cues.map((c) => c.name)).toEqual(['bossDeath']);
    }
  });

  it('maps spawns, leaks, boss mechanics and abilities', () => {
    expect(mapGameEvent({ type: 'enemySpawn', id: 1, enemyType: 'thrall', x: 0, y: 0, isBoss: false })).toEqual([]);
    expect(mapGameEvent({ type: 'enemySpawn', id: 2, enemyType: 'hollowKing', x: 0, y: 0, isBoss: true }).map((c) => c.name)).toEqual(['bossRoar']);
    expect(mapGameEvent({ type: 'enemyLeaked', id: 3, enemyType: 'thrall', leak: 1, x: 0, y: 0 }).map((c) => c.name)).toEqual(['enemyLeak']);

    const smallLeak = mapGameEvent({ type: 'enemyLeaked', id: 3, enemyType: 'thrall', leak: 1, x: 0, y: 0 })[0];
    const bigLeak = mapGameEvent({ type: 'enemyLeaked', id: 4, enemyType: 'hollowKing', leak: 20, x: 0, y: 0 })[0];
    expect(bigLeak.gain ?? 1).toBeGreaterThan(smallLeak.gain ?? 1);

    expect(mapGameEvent({ type: 'bossSummon', bossId: 1, enemyType: 'ghoul', count: 4, x: 0, y: 0 }).map((c) => c.name)).toEqual(['bossSummon']);
    expect(mapGameEvent({ type: 'bossEnrage', id: 1, x: 0, y: 0 }).map((c) => c.name)).toEqual(['bossEnrage']);

    expect(mapGameEvent({ type: 'abilityCast', abilityId: 'nova', x: 0, y: 0, radius: 135, delay: 0 }).map((c) => c.name)).toEqual(['abilityNova']);
    expect(mapGameEvent({ type: 'abilityCast', abilityId: 'starfall', x: 0, y: 0, radius: 105, delay: 0.65 }).map((c) => c.name)).toEqual(['abilityStarfallCast']);
    expect(mapGameEvent({ type: 'abilityCast', abilityId: 'rally', x: 0, y: 0, radius: 0, delay: 0 }).map((c) => c.name)).toEqual(['abilityRally']);
    expect(mapGameEvent({ type: 'abilityImpact', abilityId: 'starfall', x: 0, y: 0, radius: 105 }).map((c) => c.name)).toEqual(['abilityStarfallImpact']);
    // Nova / rally are voiced at cast time only.
    expect(mapGameEvent({ type: 'abilityImpact', abilityId: 'nova', x: 0, y: 0, radius: 135 })).toEqual([]);
    expect(mapGameEvent({ type: 'abilityImpact', abilityId: 'rally', x: 0, y: 0, radius: 0 })).toEqual([]);
  });

  it('maps build events and deliberately ignores damage ticks', () => {
    expect(mapGameEvent({ type: 'towerPlaced', towerId: 1, towerType: 'ranger', x: 0, y: 0 }).map((c) => c.name)).toEqual(['towerPlace']);
    expect(mapGameEvent({ type: 'towerUpgraded', towerId: 1, towerType: 'ranger', level: 2, mastery: null, x: 0, y: 0 }).map((c) => c.name)).toEqual(['towerUpgrade']);
    expect(mapGameEvent({ type: 'towerSold', towerId: 1, towerType: 'ranger', x: 0, y: 0, refund: 49 }).map((c) => c.name)).toEqual(['towerSell', 'coin']);
    for (const kind of ['hit', 'dot', 'ability', 'execute'] as const) {
      expect(mapGameEvent({ type: 'enemyDamaged', id: 1, x: 0, y: 0, amount: 10, school: 'physical', crit: kind === 'hit', kind })).toEqual([]);
    }
    // Unknown runtime event types are ignored without throwing.
    expect(mapGameEvent({ type: 'mystery' } as unknown as GameEvent)).toEqual([]);
  });

  it('every cue produced by every event variant is a valid, tuned SFX', () => {
    const events: GameEvent[] = [
      { type: 'waveStart', wave: 1, name: 'First Frost' },
      { type: 'waveClear', wave: 1, bonus: 32 },
      { type: 'victory', wave: 20, score: 5000 },
      { type: 'defeat', wave: 20 },
      { type: 'enemySpawn', id: 1, enemyType: 'gravewarden', x: 0, y: 0, isBoss: true },
      { type: 'enemyDied', id: 1, enemyType: 'hollowKing', x: 0, y: 0, bounty: 900, isBoss: true },
      { type: 'enemyDied', id: 1, enemyType: 'ghoul', x: 0, y: 0, bounty: 5, isBoss: false },
      { type: 'enemyLeaked', id: 1, enemyType: 'golem', leak: 2, x: 0, y: 0 },
      { type: 'towerShot', towerId: 1, towerType: 'storm', mastery: 'a', x: 0, y: 0, targetIds: [1, 2], targetX: 0, targetY: 0, school: 'magic', splashRadius: 0, crit: false },
      { type: 'towerPlaced', towerId: 1, towerType: 'ward', x: 0, y: 0 },
      { type: 'towerUpgraded', towerId: 1, towerType: 'ranger', level: 4, mastery: 'b', x: 0, y: 0 },
      { type: 'towerSold', towerId: 1, towerType: 'ranger', x: 0, y: 0, refund: 10 },
      { type: 'abilityCast', abilityId: 'starfall', x: 0, y: 0, radius: 105, delay: 0.65 },
      { type: 'abilityImpact', abilityId: 'starfall', x: 0, y: 0, radius: 105 },
      { type: 'bossSummon', bossId: 1, enemyType: 'wraith', count: 3, x: 0, y: 0 },
      { type: 'bossEnrage', id: 1, x: 0, y: 0 },
      { type: 'error', message: 'Cannot build there' },
    ];
    for (const event of events) {
      for (const cue of mapGameEvent(event)) {
        expect(SFX_NAMES).toContain(cue.name);
        expect(SFX_MIN_GAP_MS[cue.name]).toBeGreaterThan(0);
        if (cue.gain !== undefined) expect(cue.gain).toBeGreaterThan(0);
        if (cue.delayMs !== undefined) expect(cue.delayMs).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

/* -------------------------------------------------------------------------- */
/* Throttle                                                                   */
/* -------------------------------------------------------------------------- */

describe('SfxThrottle', () => {
  it('enforces per-name minimum gaps and independent names', () => {
    const throttle = new SfxThrottle();
    expect(throttle.tryAcquire('uiClick', 1000).allowed).toBe(true);
    expect(throttle.tryAcquire('uiClick', 1000 + SFX_MIN_GAP_MS.uiClick - 1).allowed).toBe(false);
    expect(throttle.tryAcquire('uiClick', 1000 + SFX_MIN_GAP_MS.uiClick).allowed).toBe(true);
    // A different name is not affected by uiClick's gap.
    expect(throttle.tryAcquire('uiHover', 1000 + SFX_MIN_GAP_MS.uiClick).allowed).toBe(true);
  });

  it('suppresses duplicate death sounds fired in the same frame', () => {
    const throttle = new SfxThrottle();
    let allowed = 0;
    const now = 5000;
    for (let i = 0; i < 50; i++) {
      if (throttle.tryAcquire('enemyDeath', now).allowed) allowed++;
    }
    expect(allowed).toBe(1);
    // After the gap another death can tick.
    expect(throttle.tryAcquire('enemyDeath', now + SFX_MIN_GAP_MS.enemyDeath).allowed).toBe(true);
  });

  it('caps combat cues per window but never blocks critical or UI cues', () => {
    const throttle = new SfxThrottle();
    const now = 10000;
    const combat: CanonicalSfxName[] = ['arrowShot', 'arrowCrit', 'enemyDeath', 'enemyDeathHeavy', 'lightningChain', 'frostCast', 'hexCast'];
    let allowed = 0;
    for (const name of combat) {
      if (throttle.tryAcquire(name, now).allowed) allowed++;
    }
    expect(allowed).toBe(COMBAT_BUDGET.max);
    // Same window: combat is blocked ...
    expect(throttle.tryAcquire('mortarExplosion', now + 10).allowed).toBe(false);
    // ... critical and UI cues are not.
    expect(throttle.tryAcquire('bossEnrage', now + 10).allowed).toBe(true);
    expect(throttle.tryAcquire('waveHorn', now + 10).allowed).toBe(true);
    expect(throttle.tryAcquire('uiClick', now + 10).allowed).toBe(true);
    // Next window: combat is allowed again.
    expect(throttle.tryAcquire('arrowShot', now + COMBAT_BUDGET.windowMs).allowed).toBe(true);
  });

  it('does not consume budget or gap when a cue is blocked', () => {
    const throttle = new SfxThrottle({ combatBudget: 1, combatWindowMs: 100 });
    expect(throttle.tryAcquire('arrowShot', 1000).allowed).toBe(true);
    // Blocked by budget; should not advance arrowShot's own gap timestamp.
    expect(throttle.tryAcquire('arrowCrit', 1010).allowed).toBe(false);
    expect(throttle.tryAcquire('arrowShot', 1050).allowed).toBe(false); // 50ms < 80ms gap
    expect(throttle.tryAcquire('arrowShot', 1100).allowed).toBe(true); // gap + budget satisfied
  });

  it('reset() clears both gaps and the combat window', () => {
    const throttle = new SfxThrottle();
    expect(throttle.tryAcquire('arrowShot', 100).allowed).toBe(true);
    expect(throttle.tryAcquire('arrowShot', 105).allowed).toBe(false);
    throttle.reset();
    expect(throttle.tryAcquire('arrowShot', 106).allowed).toBe(true);
  });

  it('survives a synthetic 100-enemy wave without letting the mix flood', () => {
    // Emulate 100 enemies dying + several towers firing over ~1.5 seconds of frames.
    const throttle = new SfxThrottle();
    let combatStarted = 0;
    let totalCues = 0;
    for (let frame = 0; frame < 90; frame++) {
      const now = frame * 16.7;
      // First 30 frames (~0.5 s): four enemy deaths per frame (120 total)...
      if (frame < 30) {
        for (let i = 0; i < 4; i++) {
          totalCues++;
          if (throttle.tryAcquire('enemyDeath', now).allowed) combatStarted++;
        }
      }
      // ...and two tower shots per frame throughout.
      for (let i = 0; i < 2; i++) {
        totalCues++;
        if (throttle.tryAcquire(i === 0 ? 'arrowShot' : 'lightningChain', now).allowed) combatStarted++;
      }
    }
    // At most ~5 combat starts per 100ms over ~1.5s, and clearly below the cue attempts.
    expect(combatStarted).toBeLessThanOrEqual(Math.ceil(1500 / COMBAT_BUDGET.windowMs) * COMBAT_BUDGET.max + COMBAT_BUDGET.max);
    expect(combatStarted).toBeLessThan(totalCues / 4);
    expect(combatStarted).toBeGreaterThan(5);
  });
});

/* -------------------------------------------------------------------------- */
/* Engine safety in Node (no AudioContext)                                    */
/* -------------------------------------------------------------------------- */

describe('AudioEngine graceful no-op without WebAudio', () => {
  it('imports the singleton without touching DOM/WebAudio globals', () => {
    expect(audio).toBeTruthy();
    expect(typeof audio.unlock).toBe('function');
    expect(typeof audio.playMusic).toBe('function');
    expect(typeof audio.stopMusic).toBe('function');
    expect(typeof audio.playSfx).toBe('function');
    expect(typeof audio.handleGameEvents).toBe('function');
    expect(typeof audio.dispose).toBe('function');
    expect(audio.isUnlocked()).toBe(false);
  });

  it('never throws for any public call before / after unlock in Node', async () => {
    const engine = createAudioEngine();
    engine.setMusicVolume(0.5);
    engine.setSfxVolume(0.5);
    engine.setMuted(false);

    // Requests made before unlock are remembered.
    engine.playMusic('menu');
    expect(engine.getDiagnostics().desiredMusicMode).toBe('menu');
    expect(engine.getMusicMode()).toBeNull();

    // Invalid volumes are ignored; valid ones clamp.
    engine.setMusicVolume(Number.NaN);
    engine.setMusicVolume(5);
    expect(engine.getDiagnostics().musicVolume).toBe(1);
    engine.setMusicVolume(0.62);

    // No AudioContext in Node: unlock resolves quietly and nothing starts.
    await expect(engine.unlock()).resolves.toBeUndefined();
    expect(engine.isUnlocked()).toBe(false);
    expect(engine.getMusicMode()).toBeNull();
    expect(engine.getDiagnostics().contextState).toBe('none');
    expect(engine.getOutputLevel()).toEqual({ peak: 0, rms: 0 });

    // Calling these with no context is a safe no-op.
    for (const mode of MUSIC_MODES) engine.playMusic(mode);
    engine.stopMusic();
    for (const name of SFX_NAMES) engine.playSfx(name);
    engine.playSfx('click');
    engine.playSfx('notARealSfx' as SfxName);
    engine.handleGameEvents([
      { type: 'waveStart', wave: 1, name: 'First Frost' },
      { type: 'towerShot', towerId: 1, towerType: 'mortar', mastery: null, x: 0, y: 0, targetIds: [1], targetX: 0, targetY: 0, school: 'magic', splashRadius: 54, crit: false },
      { type: 'enemyDied', id: 1, enemyType: 'thrall', x: 0, y: 0, bounty: 6, isBoss: false },
      null as unknown as GameEvent,
    ]);
    engine.handleGameEvents([]);
    engine.handleGameEvents(null as unknown as GameEvent[]);

    // Nothing was actually voiced, but state bookkeeping is sane.
    const diag = engine.getDiagnostics();
    expect(diag.sfxPlayed).toBe(0);
    expect(diag.activeSfxVoices).toBe(0);
    expect(diag.muted).toBe(false);
    expect(diag.musicVolume).toBeCloseTo(0.62, 5);
    expect(diag.sfxVolume).toBe(0.5);

    engine.setMuted(true);
    expect(engine.getDiagnostics().muted).toBe(true);
    engine.setMuted(false);

    // dispose() is idempotent and revivable; volume/mute preferences survive.
    // (stopMusic() above cleared the pending mode, so none is remembered here.)
    engine.dispose();
    engine.dispose();
    expect(engine.getDiagnostics().contextState).toBe('none');
    expect(engine.getDiagnostics().desiredMusicMode).toBeNull();
    expect(engine.getDiagnostics().musicVolume).toBeCloseTo(0.62, 5);
    expect(engine.getDiagnostics().sfxVolume).toBeCloseTo(0.5, 5);

    engine.stopMusic();
    expect(engine.getDiagnostics().desiredMusicMode).toBeNull();

    await engine.unlock();
    engine.dispose();
  });

  it('singleton dispose / re-unlock stays safe in Node', async () => {
    await audio.unlock();
    audio.setMusicVolume(0.62);
    audio.setSfxVolume(0.72);
    audio.setMuted(false);
    audio.playMusic('campaign');
    expect(audio.getDiagnostics().desiredMusicMode).toBe('campaign');
    audio.stopMusic();
    audio.dispose();
    await audio.unlock();
    expect(audio.isUnlocked()).toBe(false);
    audio.dispose();
    // Restore the default desired state for any other test that shares the singleton.
    audio.setMusicVolume(AUDIO_DEFAULTS.musicVolume);
    audio.setSfxVolume(AUDIO_DEFAULTS.sfxVolume);
  });
});
