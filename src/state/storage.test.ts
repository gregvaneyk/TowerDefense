import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, startNextWave } from '../game/engine';
import {
  clearSavedRun,
  defaultProgress,
  defaultSettings,
  isMapUnlocked,
  loadProgress,
  loadSavedRun,
  loadSettings,
  recordRun,
  saveProgress,
  saveRun,
  saveSettings,
} from './storage';

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(key: string) {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  setItem(key: string, value: string) {
    this.data.set(key, String(value));
  }
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: new MemoryStorage(),
    configurable: true,
    writable: true,
  });
});

describe('progress and settings storage', () => {
  it('starts clean with only the first map unlocked and sensible defaults', () => {
    const progress = loadProgress();
    expect(progress.version).toBe(1);
    expect(isMapUnlocked(progress, 'frostgate')).toBe(true);
    expect(isMapUnlocked(progress, 'sundered')).toBe(false);
    expect(isMapUnlocked(progress, 'hollowcrown')).toBe(false);
    expect(defaultSettings().damageNumbers).toBe(true);
    expect(defaultSettings().muted).toBe(false);
  });

  it('round-trips settings and progress, and rejects out-of-range settings without overwriting them', () => {
    saveSettings({ ...defaultSettings(), musicVolume: 35, sfxVolume: 80, muted: true, reducedMotion: true, damageNumbers: false });
    const settings = loadSettings();
    expect(settings).toMatchObject({ musicVolume: 35, sfxVolume: 80, muted: true, reducedMotion: true, damageNumbers: false });

    const p = defaultProgress();
    p.tutorialSeen = true;
    p.hasSeenManual = true;
    p.maps.frostgate.bestScore.warden = 1234;
    saveProgress(p);
    expect(loadProgress()).toMatchObject({ tutorialSeen: true, hasSeenManual: true });
    expect(loadProgress().maps.frostgate.bestScore.warden).toBe(1234);

    // Settings are strictly validated now: out-of-range values are not silently clamped.
    // The fallback is returned for this session and the unreadable original is preserved.
    const badSettingsRaw = JSON.stringify({ musicVolume: 999, sfxVolume: -4, muted: 'yes' });
    localStorage.setItem('frostfall.settings.v1', badSettingsRaw);
    const safe = loadSettings();
    expect(safe).toEqual(defaultSettings());
    expect(localStorage.getItem('frostfall.settings.v1')).toBe(badSettingsRaw);
    expect(JSON.parse(localStorage.getItem('frostfall.recovery.settings.v1') ?? '{}').raw).toBe(badSettingsRaw);
  });

  it('survives corrupt JSON without throwing', () => {
    localStorage.setItem('frostfall.progress.v1', '{bad json');
    localStorage.setItem('frostfall.settings.v1', '[]');
    localStorage.setItem('frostfall.run.v1', 'null');
    expect(loadProgress().version).toBe(1);
    expect(loadSettings().musicVolume).toBe(defaultSettings().musicVolume);
    expect(loadSavedRun()).toBeNull();
  });
});

describe('run persistence', () => {
  it('saves prep/combat runs, restores a working state, and clears finished runs', () => {
    const state = createGame({ mapId: 'frostgate', difficulty: 'warden' });
    startNextWave(state);
    saveRun(state);
    const loaded = loadSavedRun();
    expect(loaded?.state.mapId).toBe('frostgate');
    expect(loaded?.state.wave).toBe(1);
    expect(loaded?.state.phase).toBe('combat');
    // JSON round-trip produces a fully independent, serialisable state.
    expect(JSON.parse(JSON.stringify(loaded?.state)).version).toBe(1);
    state.phase = 'victory';
    saveRun(state);
    expect(loadSavedRun()).toBeNull();
    state.phase = 'combat';
    saveRun(state);
    clearSavedRun();
    expect(loadSavedRun()).toBeNull();
  });
});

describe('recordRun & campaign unlocks', () => {
  it('records a victory, best score, and unlocks the next map', () => {
    const progress = defaultProgress();
    const state = createGame({ mapId: 'frostgate', difficulty: 'warden' });
    state.phase = 'victory';
    state.stats.score = 5400;
    state.stats.wavesCleared = 20;
    const rec = recordRun(progress, state);
    expect(rec.newBestScore).toBe(true);
    expect(rec.newBestWave).toBe(true);
    expect(rec.unlockedMap).toBe('sundered');
    expect(rec.progress.maps.frostgate.cleared.warden).toBe(true);
    expect(isMapUnlocked(rec.progress, 'sundered')).toBe(true);
    expect(isMapUnlocked(rec.progress, 'hollowcrown')).toBe(false);
    expect(rec.progress.maps.frostgate.bestScore.warden).toBe(5400);
  });

  it('keeps the higher of two scores and does not re-unlock a map', () => {
    let progress = defaultProgress();
    const win = createGame({ mapId: 'frostgate', difficulty: 'wanderer' });
    win.phase = 'victory';
    win.stats.score = 3000;
    win.stats.wavesCleared = 20;
    progress = recordRun(progress, win).progress;

    const lower = createGame({ mapId: 'frostgate', difficulty: 'wanderer' });
    lower.phase = 'victory';
    lower.stats.score = 1200;
    lower.stats.wavesCleared = 20;
    const rec = recordRun(progress, lower);
    expect(rec.newBestScore).toBe(false);
    expect(rec.unlockedMap).toBeNull();
    expect(rec.progress.maps.frostgate.bestScore.wanderer).toBe(3000);

    const higher = createGame({ mapId: 'frostgate', difficulty: 'wanderer' });
    higher.phase = 'defeat';
    higher.stats.score = 9000;
    higher.stats.wavesCleared = 17;
    const rec2 = recordRun(rec.progress, higher);
    expect(rec2.newBestScore).toBe(true);
    expect(rec2.progress.maps.frostgate.bestWave).toBe(20);
    expect(rec2.newBestWave).toBe(false);
    expect(rec2.unlockedMap).toBeNull();
  });

  it('tracks Endless bests separately from campaign clears and unlocks', () => {
    let progress = defaultProgress();
    const win = createGame({ mapId: 'frostgate', difficulty: 'warden' });
    win.phase = 'victory';
    win.stats.score = 5000;
    win.stats.wavesCleared = 20;
    progress = recordRun(progress, win).progress;

    const endless = createGame({ mapId: 'frostgate', difficulty: 'warden' });
    endless.endless = true;
    endless.wave = 27;
    endless.phase = 'defeat';
    endless.stats.wavesCleared = 26;
    endless.stats.score = 15000;
    const rec = recordRun(progress, endless);
    expect(rec.newEndlessBest).toBe(true);
    expect(rec.progress.maps.frostgate.endlessBest).toBe(26);
    expect(rec.progress.maps.frostgate.bestScore.warden).toBe(15000);
    expect(rec.progress.maps.sundered.cleared.warden).toBeUndefined();
    expect(rec.unlockedMap).toBeNull();
  });
});
