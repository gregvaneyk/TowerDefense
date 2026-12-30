import { beforeEach, describe, expect, it } from 'vitest';
import { createGame, drainEvents, placeTower, startNextWave, stepGame } from '../game/engine';
import {
  applyBackup,
  createBackup,
  getPreImportBackup,
  parseBackup,
  preservePreImportBackup,
  serializeBackup,
  summarizeBackup,
} from './backup';
import { defaultProgress, defaultSettings, loadAppData, saveProgress, saveSettings, STORAGE_KEYS } from './storage';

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

function sampleRun() {
  const state = createGame({ mapId: 'frostgate', difficulty: 'warden' });
  placeTower(state, 'ranger', 9, 5);
  startNextWave(state);
  for (let i = 0; i < 120; i++) {
    stepGame(state, 1 / 60);
    drainEvents(state);
  }
  return { version: 1 as const, savedAt: Date.now(), state: { ...state, events: [] } };
}

function richProgress() {
  const p = defaultProgress();
  p.maps.frostgate.cleared.warden = true;
  p.maps.frostgate.bestScore.warden = 5432;
  p.maps.frostgate.bestWave = 20;
  p.maps.frostgate.endlessBest = 26;
  p.tutorialSeen = true;
  return p;
}

describe('backup export/import', () => {
  it('creates, serialises, parses and summarises a complete backup', () => {
    const progress = richProgress();
    const settings = { ...defaultSettings(), musicVolume: 35, mutated: true } as any;
    const run = sampleRun();
    const backup = createBackup(progress, settings, run, new Date('2026-12-30T12:00:00.000Z'));
    expect(backup).toMatchObject({ format: 'frostfall-backup', version: 1, exportedAt: '2026-12-30T12:00:00.000Z' });
    const text = serializeBackup(progress, settings, run);
    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.progress.maps.frostgate.bestScore.warden).toBe(5432);
    expect(parsed.value.savedRun?.state.mapId).toBe('frostgate');
    const summary = summarizeBackup(parsed.value);
    expect(summary.mapsHeld).toBe(1);
    expect(summary.mapsTotal).toBe(6);
    expect(summary.heldLabels).toEqual(['Frostgate Pass']);
    expect(summary.bestScore).toBe(5432);
    expect(summary.endlessBest).toBe(26);
    expect(summary.hasSavedRun).toBe(true);
    expect(summary.savedRunLabel).toContain('Frostgate Pass');
    expect(summary.savedRunLabel).toContain('Warden');
    expect(summary.settingsSummary).toContain('music 35%');
  });

  it('accepts a legacy backup whose progress lacks newer map records, filling safe defaults', () => {
    const backup = createBackup(
      {
        version: 1,
        tutorialSeen: true,
        hasSeenManual: false,
        maps: {
          frostgate: { cleared: { warden: true }, bestScore: { warden: 1000 }, bestWave: 20, endlessBest: 0 },
          sundered: { cleared: {}, bestScore: {}, bestWave: 0, endlessBest: 0 },
          hollowcrown: { cleared: {}, bestScore: {}, bestWave: 0, endlessBest: 0 },
        },
      } as any,
      defaultSettings(),
      null,
    );
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.progress.maps.frostgate.cleared.warden).toBe(true);
      expect(parsed.value.progress.maps.drownedabbey).toEqual({ cleared: {}, bestScore: {}, bestWave: 0, endlessBest: 0 });
      expect(parsed.value.savedRun).toBeNull();
    }
  });

  it.each([
    ['malformed JSON', '{nope'],
    ['not an object', '[]'],
    ['wrong format', JSON.stringify({ format: 'something-else', version: 1, progress: {}, settings: {} })],
    ['future version', JSON.stringify({ format: 'frostfall-backup', version: 2, progress: {}, settings: {} })],
    ['missing progress', JSON.stringify({ format: 'frostfall-backup', version: 1, settings: defaultSettings() })],
    ['missing settings', JSON.stringify({ format: 'frostfall-backup', version: 1, progress: defaultProgress() })],
    ['invalid settings', JSON.stringify({ format: 'frostfall-backup', version: 1, progress: defaultProgress(), settings: { musicVolume: 500 } })],
    [
      'invalid progress',
      JSON.stringify({
        format: 'frostfall-backup',
        version: 1,
        progress: {
          version: 1,
          maps: { frostgate: { cleared: { warden: 'yes' }, bestScore: {}, bestWave: 0, endlessBest: 0 } },
        },
        settings: defaultSettings(),
      }),
    ],
    ['invalid saved run', JSON.stringify({ format: 'frostfall-backup', version: 1, progress: defaultProgress(), settings: defaultSettings(), savedRun: { version: 1, savedAt: 1, state: { version: 1, mapId: 'frostgate' } } })],
  ])('rejects invalid backup: %s, with a readable summary', (_label, raw) => {
    const result = parseBackup(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.summary.length).toBeGreaterThan(5);
      expect(result.issues.length).toBeGreaterThan(0);
    }
  });

  it('does not touch existing storage during validation or a cancelled import', () => {
    const existingProgress = richProgress();
    const existingSettings = { ...defaultSettings(), musicVolume: 11 };
    saveProgress(existingProgress);
    saveSettings(existingSettings);
    const rawProgress = localStorage.getItem(STORAGE_KEYS.progress);
    const rawSettings = localStorage.getItem(STORAGE_KEYS.settings);
    const bad = parseBackup('{"format":"frostfall-backup","version":1,"progress":{},"settings":{}}');
    expect(bad.ok).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(rawProgress);
    expect(localStorage.getItem(STORAGE_KEYS.settings)).toBe(rawSettings);
  });

  it('applies a valid backup after confirmation and keeps an automatic pre-import backup of the old data', () => {
    const oldProgress = defaultProgress();
    oldProgress.maps.frostgate.bestScore.warden = 777;
    saveProgress(oldProgress);
    saveSettings({ ...defaultSettings(), musicVolume: 15 });
    const oldRawProgress = localStorage.getItem(STORAGE_KEYS.progress);
    const oldRawSettings = localStorage.getItem(STORAGE_KEYS.settings);

    const newProgress = richProgress();
    newProgress.maps.sundered.cleared.wanderer = true;
    const newSettings = { ...defaultSettings(), musicVolume: 41, reducedMotion: true };
    const newRun = sampleRun();
    const backup = createBackup(newProgress, newSettings, newRun, new Date());
    expect(applyBackup(backup).ok).toBe(true);

    // Current data replaced…
    expect(loadAppData().progress.maps.sundered.cleared.wanderer).toBe(true);
    expect(loadAppData().progress.maps.frostgate.bestScore.warden).toBe(5432);
    expect(loadAppData().settings.musicVolume).toBe(41);
    expect(loadAppData().savedRun?.state.mapId).toBe('frostgate');

    // …and the previous raw values are preserved by the automatic pre-import backup.
    const preImport = getPreImportBackup();
    expect(preImport).not.toBeNull();
    expect(preImport?.raw[STORAGE_KEYS.progress]).toBe(oldRawProgress);
    expect(preImport?.raw[STORAGE_KEYS.settings]).toBe(oldRawSettings);

    // A backup with no saved run clears only the run key, leaving progress/settings imported.
    const noRun = createBackup(newProgress, newSettings, null, new Date());
    expect(applyBackup(noRun).ok).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.run)).toBeNull();
  });

  it('preserves corrupt raw values in the pre-import backup as verbatim strings', () => {
    localStorage.setItem(STORAGE_KEYS.progress, '{broken progress');
    localStorage.setItem(STORAGE_KEYS.run, '{"bad":true}');
    expect(preservePreImportBackup()).toBe(true);
    const pre = getPreImportBackup();
    expect(pre?.raw[STORAGE_KEYS.progress]).toBe('{broken progress');
    expect(pre?.raw[STORAGE_KEYS.run]).toBe('{"bad":true}');
    expect(pre?.raw[STORAGE_KEYS.settings]).toBeNull();
  });

  it('refuses to apply a tampered/invalid backup object and leaves storage unchanged', () => {
    const before = localStorage.getItem(STORAGE_KEYS.progress);
    const tampered = { ...createBackup(defaultProgress(), defaultSettings(), null), version: 99 } as any;
    const result = applyBackup(tampered);
    expect(result.ok).toBe(false);
    expect(getPreImportBackup()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before);
  });

  it('returns null for no pre-import backup and gracefully handles an empty or absent storage', () => {
    expect(getPreImportBackup()).toBeNull();
    expect(preservePreImportBackup()).toBe(false);
    expect(applyBackup(createBackup(defaultProgress(), defaultSettings(), null))).toMatchObject({ ok: true });
    expect(loadAppData().progress.maps.frostgate.cleared).toEqual({});
  });
});
