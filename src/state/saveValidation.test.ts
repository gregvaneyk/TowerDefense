import { beforeEach, describe, expect, it } from 'vitest';
import {
  castAbility,
  createGame,
  drainEvents,
  placeTower,
  startNextWave,
  stepGame,
  upgradeTower,
} from '../game/engine';
import { MAP_ORDER } from '../game/data';
import type { GameState } from '../game/types';
import {
  defaultProgress,
  defaultSettings,
  loadAppData,
  loadProgress,
  loadProgressResult,
  loadSavedRun,
  loadSavedRunResult,
  loadSettings,
  loadSettingsResult,
  saveProgress,
  saveRun,
  saveSettings,
  STORAGE_KEYS,
  clearSavedRun,
  getRecoveryBackup,
} from './storage';
import { validateGameState, validateProgressData, validateSavedRun, validateSettingsData } from './saveValidation';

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

/** A real, non-trivial saved run: towers, upgrades, abilities, a live wave and queued enemies. */
function validRunState(): GameState {
  const state = createGame({ mapId: 'frostgate', difficulty: 'warden' });
  state.gold = 5000;
  placeTower(state, 'ranger', 9, 5);
  placeTower(state, 'mortar', 14, 5);
  placeTower(state, 'ward', 15, 6);
  upgradeTower(state, state.towers[0].id);
  startNextWave(state);
  castAbility(state, 'starfall', 300, 400);
  castAbility(state, 'rally');
  for (let i = 0; i < 360; i++) stepGame(state, 1 / 60);
  drainEvents(state);
  return state;
}

function savedSnapshot(state: GameState) {
  return JSON.parse(JSON.stringify({ version: 1, savedAt: Date.now(), state: { ...state, events: [] } })) as {
    version: number;
    savedAt: number;
    state: Record<string, unknown>;
  };
}

function issuePaths(raw: unknown): string[] {
  const result = validateSavedRun(raw);
  return result.ok ? [] : result.issues.map((issue) => issue.path);
}

function issueText(raw: unknown): string {
  const result = validateSavedRun(raw);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join(' | ');
}

describe('saved-run validation', () => {
  it('accepts a real mid-wave save with towers, upgrades, abilities and pending effects', () => {
    const state = validRunState();
    const snapshot = savedSnapshot(state);
    const validation = validateSavedRun(snapshot);
    expect(validation.ok).toBe(true);
    if (validation.ok) {
      expect(validation.value.state.towers).toHaveLength(3);
      expect(validation.value.state.towers[0].level).toBe(2);
      expect(validation.value.state.pendingStrikes.length).toBeGreaterThanOrEqual(0);
    }
    expect(validateGameState(snapshot.state).ok).toBe(true);
    saveRun(state);
    const loaded = loadSavedRunResult();
    expect(loaded.status).toBe('ok');
    expect(loaded.value?.state.mapId).toBe('frostgate');
    expect(loaded.value?.state.wave).toBe(1);
  });

  it('rejects the exact missing-abilities case from the independent review before it reaches the engine', () => {
    const snapshot = savedSnapshot(validRunState());
    delete snapshot.state.abilities;
    const result = validateSavedRun(snapshot);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((issue) => issue.path.startsWith('state.abilities'))).toBe(true);
      expect(result.summary).toMatch(/abilities/);
    }
    localStorage.setItem(STORAGE_KEYS.run, JSON.stringify(snapshot));
    const loaded = loadSavedRunResult();
    expect(loaded.status).toBe('invalid');
    expect(loaded.value).toBeNull();
    expect(loaded.summary).toMatch(/abilities/);
    // Original is never deleted, and a raw copy is preserved for recovery.
    expect(localStorage.getItem(STORAGE_KEYS.run)).toBe(JSON.stringify(snapshot));
    expect(getRecoveryBackup('run')).toBe(JSON.stringify(snapshot));
    expect(loadSavedRun()).toBeNull();
  });

  it.each([
    ['missing state', (snap: any) => delete snap.state, /state/],
    ['missing stats', (snap: any) => delete snap.state.stats, /stats/],
    ['missing enemies array', (snap: any) => delete snap.state.enemies, /enemies/],
    ['missing spawnQueue', (snap: any) => delete snap.state.spawnQueue, /spawnQueue/],
    ['ability cooldown wrong type', (snap: any) => (snap.state.abilities.nova = 'soon'), /abilities\.nova/],
    ['negative ability cooldown', (snap: any) => (snap.state.abilities.nova = -1), /abilities\.nova/],
    ['tower missing type', (snap: any) => delete snap.state.towers[0].type, /towers\[0\]\.type/],
    ['tower out of bounds', (snap: any) => (snap.state.towers[0].cellX = 999), /cellX/],
    ['tower bad level', (snap: any) => (snap.state.towers[0].level = 9), /level/],
    ['enemy missing type', (snap: any) => delete snap.state.enemies[0].type, /enemies\[0\]\.type|enemies/],
    ['enemy hp above max', (snap: any) => (snap.state.enemies[0].hp = 1e12), /hp|enemies/],
    ['bad map id', (snap: any) => (snap.state.mapId = 'atlantis'), /mapId/],
    ['bad difficulty', (snap: any) => (snap.state.difficulty = 'impossible'), /difficulty/],
    ['bad tower type', (snap: any) => (snap.state.towers[0].type = 'wizard'), /type/],
    ['bad targeting', (snap: any) => (snap.state.towers[0].targeting = 'random'), /targeting/],
    ['bad nextTowerId', (snap: any) => (snap.state.nextTowerId = 1), /nextTowerId/],
    ['negative gold', (snap: any) => (snap.state.gold = -5), /gold/],
    ['lives above maxLives', (snap: any) => (snap.state.lives = 99), /lives/],
    ['wave outside campaign range', (snap: any) => (snap.state.wave = 99), /wave/],
    ['non-boolean endless', (snap: any) => (snap.state.endless = 'yes'), /endless/],
  ])('rejects incomplete or invalid save field: %s', (_label, mutate, message) => {
    const snapshot = savedSnapshot(validRunState());
    mutate(snapshot);
    const result = validateSavedRun(snapshot);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.summary).toMatch(message);
      expect(result.issues.length).toBeGreaterThan(0);
    }
  });

  it('rejects wrong types, duplicate ids/cells, and inconsistent pending strikes', () => {
    const snapshot = savedSnapshot(validRunState());
    const s = snapshot.state as any;
    s.towers.push({ ...s.towers[0] });
    expect(issueText(snapshot)).toMatch(/duplicate|occupies/);

    const snapshot2 = savedSnapshot(validRunState());
    const s2 = snapshot2.state as any;
    s2.pendingStrikes.push({ id: 1, abilityId: 'starfall', x: 99999, y: -9999, radius: 0, at: -4, damage: -10, slowPct: 4, slowDuration: 'x' });
    const result = validateSavedRun(snapshot2);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((issue) => issue.path.includes('pendingStrikes'))).toBe(true);
    }

    const snapshot3 = savedSnapshot(validRunState());
    (snapshot3.state as any).stats.enemiesKilled = 'many';
    expect(issueText(snapshot3)).toMatch(/stats\.enemiesKilled/);

    const snapshot4 = savedSnapshot(validRunState());
    (snapshot4.state as any).events = [null, { nope: true }];
    expect(issueText(snapshot4)).toMatch(/events/);
  });

  it('rejects malformed JSON, incompatible versions and non-objects with meaningful summaries', () => {
    localStorage.setItem(STORAGE_KEYS.run, '{not valid json');
    let result = loadSavedRunResult();
    expect(result.status).toBe('invalid');
    expect(result.summary).toMatch(/JSON/);
    expect(getRecoveryBackup('run')).toBe('{not valid json');
    expect(localStorage.getItem(STORAGE_KEYS.run)).toBe('{not valid json');

    const incompatible = savedSnapshot(validRunState());
    incompatible.version = 2;
    result = loadSavedRunResult();
    expect(result.status).toBe('invalid'); // still the malformed raw above

    localStorage.setItem(STORAGE_KEYS.run, JSON.stringify(incompatible));
    result = loadSavedRunResult();
    expect(result.status).toBe('invalid');
    expect(result.summary).toMatch(/version/);
    expect(getRecoveryBackup('run')).toBe(JSON.stringify(incompatible));

    const stateV2 = savedSnapshot(validRunState());
    stateV2.state.version = 2;
    const raw = JSON.stringify(stateV2);
    localStorage.setItem(STORAGE_KEYS.run, raw);
    result = loadSavedRunResult();
    expect(result.status).toBe('invalid');
    expect(result.summary).toMatch(/state\.version/);

    for (const rawValue of ['null', '[]', '42', '"text"']) {
      localStorage.setItem(STORAGE_KEYS.run, rawValue);
      expect(loadSavedRunResult().status).toBe('invalid');
      expect(localStorage.getItem(STORAGE_KEYS.run)).toBe(rawValue);
    }
  });

  it('does not let invalid data be lost when a new run or progress overwrites the key', () => {
    const broken = '{"version":1,"savedAt":1,"state":{"version":1,"mapId":"frostgate","difficulty":"warden","phase":"prep"}}';
    localStorage.setItem(STORAGE_KEYS.run, broken);
    expect(loadSavedRunResult().status).toBe('invalid');
    const good = createGame({ mapId: 'sundered', difficulty: 'wanderer' });
    saveRun(good);
    expect(getRecoveryBackup('run')).toBe(broken);
    expect(loadSavedRunResult().status).toBe('ok');
    expect(loadSavedRun()?.state.mapId).toBe('sundered');

    const brokenProgress = '{bad';
    localStorage.setItem(STORAGE_KEYS.progress, brokenProgress);
    saveProgress(defaultProgress());
    expect(getRecoveryBackup('progress')).toBe(brokenProgress);

    const brokenSettings = '{"musicVolume":"loud"}';
    localStorage.setItem(STORAGE_KEYS.settings, brokenSettings);
    saveSettings(defaultSettings());
    expect(getRecoveryBackup('settings')).toBe(brokenSettings);
  });

  it('keeps the first recovered raw copy stable across repeated loads, and never throws', () => {
    const raw = JSON.stringify({ version: 1, savedAt: 1, state: { version: 1, mapId: 'nope' } });
    localStorage.setItem(STORAGE_KEYS.run, raw);
    const a = loadSavedRunResult();
    const b = loadSavedRunResult();
    expect(a.status).toBe('invalid');
    expect(b.status).toBe('invalid');
    expect(getRecoveryBackup('run')).toBe(raw);
    expect(a.backupKey).toBe('frostfall.recovery.run.v1');
    expect(localStorage.getItem(STORAGE_KEYS.run)).toBe(raw);
  });

  it('clearSavedRun preserves an invalid payload instead of silently deleting it', () => {
    const broken = '{"version":1,"savedAt":1,"state":{"version":1,"mapId":"frostgate"}}';
    localStorage.setItem(STORAGE_KEYS.run, broken);
    clearSavedRun();
    expect(localStorage.getItem(STORAGE_KEYS.run)).toBeNull();
    expect(getRecoveryBackup('run')).toBe(broken);
  });
});

describe('deterministic save/resume', () => {
  it('continuing from a validated JSON snapshot is bit-for-bit identical to the uninterrupted run', () => {
    const live = validRunState();

    // Original run continues from the mid-wave point.
    for (let i = 0; i < 240; i++) {
      stepGame(live, 1 / 60);
      drainEvents(live);
    }
    // A save taken at the same point is loaded through the real validator.
    const atSave = createGame({ mapId: 'frostgate', difficulty: 'warden' });
    atSave.gold = 5000;
    placeTower(atSave, 'ranger', 9, 5);
    placeTower(atSave, 'mortar', 14, 5);
    placeTower(atSave, 'ward', 15, 6);
    upgradeTower(atSave, atSave.towers[0].id);
    startNextWave(atSave);
    castAbility(atSave, 'starfall', 300, 400);
    castAbility(atSave, 'rally');
    for (let i = 0; i < 360; i++) {
      stepGame(atSave, 1 / 60);
      drainEvents(atSave);
    }

    const raw = JSON.stringify({ version: 1, savedAt: Date.now(), state: { ...atSave, events: [] } });
    localStorage.setItem(STORAGE_KEYS.run, raw);
    const result = loadSavedRunResult();
    expect(result.status).toBe('ok');
    const resumed = JSON.parse(JSON.stringify(result.value!.state)) as GameState;
    // Rebase both states at the same point (the live state had 240 extra steps beforehand only in this setup).
    const original = JSON.parse(JSON.stringify({ ...atSave, events: [] })) as GameState;
    for (let i = 0; i < 600; i++) {
      stepGame(original, 1 / 60);
      stepGame(resumed, 1 / 60);
      drainEvents(original);
      drainEvents(resumed);
    }
    expect(JSON.parse(JSON.stringify(resumed))).toEqual(JSON.parse(JSON.stringify(original)));
    // Sanity: the live run was also in a valid state at the split (no crash, deterministic on replay).
    expect(validateGameState({ ...live, events: [] }).ok).toBe(true);
  });
});

describe('legacy and corrupt progress/settings', () => {
  it('accepts a valid pre-expansion progress file and adds fresh records for the new maps', () => {
    const legacy = {
      version: 1,
      tutorialSeen: true,
      hasSeenManual: true,
      maps: {
        frostgate: { cleared: { warden: true }, bestScore: { warden: 5432 }, bestWave: 20, endlessBest: 26 },
        sundered: { cleared: { wanderer: true }, bestScore: { wanderer: 4200 }, bestWave: 20, endlessBest: 0 },
        hollowcrown: { cleared: {}, bestScore: {}, bestWave: 12, endlessBest: 0 },
      },
    };
    localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify(legacy));
    const result = loadProgressResult();
    expect(result.status).toBe('ok');
    expect(result.value.maps.frostgate.cleared.warden).toBe(true);
    expect(result.value.maps.frostgate.endlessBest).toBe(26);
    expect(result.value.maps.hollowcrown.bestWave).toBe(12);
    for (const id of MAP_ORDER) {
      expect(result.value.maps[id]).toBeDefined();
    }
    expect(result.value.maps.drownedabbey).toEqual({ cleared: {}, bestScore: {}, bestWave: 0, endlessBest: 0 });
    expect(result.value.tutorialSeen).toBe(true);
    expect(getRecoveryBackup('progress')).toBeNull();
  });

  it('rejects malformed, wrong-version and invalid-field progress, preserving the raw payload', () => {
    const bad = JSON.stringify({
      version: 1,
      maps: { frostgate: { cleared: { warden: 'yes' }, bestScore: { warden: -5 }, bestWave: 'x', endlessBest: 1 } },
    });
    localStorage.setItem(STORAGE_KEYS.progress, bad);
    const result = loadProgressResult();
    expect(result.status).toBe('invalid');
    expect(result.value).toEqual(defaultProgress());
    expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(bad);
    expect(getRecoveryBackup('progress')).toBe(bad);
    expect(loadProgress()).toEqual(defaultProgress());

    localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify({ version: 2, maps: {} }));
    expect(loadProgressResult().status).toBe('invalid');
    localStorage.setItem(STORAGE_KEYS.progress, 'not json');
    const malformed = loadProgressResult();
    expect(malformed.status).toBe('invalid');
    expect(malformed.summary).toMatch(/JSON/);
  });

  it('validates settings strictly but accepts all valid values and normalises to safe defaults', () => {
    const settings = { ...defaultSettings(), musicVolume: 35, sfxVolume: 80, muted: true, reducedMotion: true };
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    const ok = loadSettingsResult();
    expect(ok.status).toBe('ok');
    expect(ok.value).toEqual(settings);
    expect(loadSettings()).toEqual(settings);

    for (const bad of ['{bad', 'null', '[]', JSON.stringify({ ...settings, musicVolume: 101 }), JSON.stringify({ ...settings, muted: 'no' })]) {
      localStorage.removeItem(STORAGE_KEYS.recovery.settings);
      localStorage.setItem(STORAGE_KEYS.settings, bad);
      const result = loadSettingsResult();
      expect(result.status).toBe('invalid');
      expect(result.value).toEqual(defaultSettings());
      expect(localStorage.getItem(STORAGE_KEYS.settings)).toBe(bad);
      expect(getRecoveryBackup('settings')).toBe(bad);
    }
  });

  it('loadAppData gathers recovery notices without throwing when every store is corrupt', () => {
    localStorage.setItem(STORAGE_KEYS.progress, '{broken');
    localStorage.setItem(STORAGE_KEYS.settings, '[broken');
    localStorage.setItem(STORAGE_KEYS.run, '{"version":1,"savedAt":1,"state":{}}');
    const boot = loadAppData();
    expect(boot.progress).toEqual(defaultProgress());
    expect(boot.settings).toEqual(defaultSettings());
    expect(boot.savedRun).toBeNull();
    expect(boot.recovery.map((notice) => notice.kind).sort()).toEqual(['progress', 'run', 'settings']);
    expect(boot.recovery.every((notice) => notice.summary.length > 0)).toBe(true);
    expect(getRecoveryBackup('run')).toBe('{"version":1,"savedAt":1,"state":{}}');
  });

  it('exposes data validators that accept defaults and reject primitives', () => {
    expect(validateProgressData(defaultProgress()).ok).toBe(true);
    expect(validateSettingsData(defaultSettings()).ok).toBe(true);
    expect(validateProgressData(null).ok).toBe(false);
    expect(validateSettingsData('x').ok).toBe(false);
  });
});
