import type { DifficultyId, GameState, MapId } from '../game/types';
import { MAPS, MAP_ORDER } from '../game/maps';
import {
  validateProgressData,
  validateSavedRun,
  validateSettingsData,
  type ValidationIssue,
} from './saveValidation';

export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  reducedMotion: boolean;
  damageNumbers: boolean;
  screenShake: boolean;
}

export interface MapProgress {
  cleared: Partial<Record<DifficultyId, boolean>>;
  bestScore: Partial<Record<DifficultyId, number>>;
  bestWave: number;
  endlessBest: number;
}

export interface Progress {
  version: 1;
  maps: Record<MapId, MapProgress>;
  tutorialSeen: boolean;
  hasSeenManual: boolean;
}

export interface SavedRun {
  version: 1;
  state: GameState;
  savedAt: number;
}

export interface RunRecordResult {
  progress: Progress;
  newBestScore: boolean;
  newBestWave: boolean;
  newEndlessBest: boolean;
  unlockedMap: MapId | null;
}

const PROGRESS_KEY = 'frostfall.progress.v1';
const SETTINGS_KEY = 'frostfall.settings.v1';
const RUN_KEY = 'frostfall.run.v1';
const RECOVERY_KEYS: Record<RecoveryKind, string> = {
  progress: 'frostfall.recovery.progress.v1',
  settings: 'frostfall.recovery.settings.v1',
  run: 'frostfall.recovery.run.v1',
};

export type RecoveryKind = 'run' | 'progress' | 'settings';

export interface RecoveryNotice {
  kind: RecoveryKind;
  summary: string;
  issues: ValidationIssue[];
  backupKey: string;
  capturedAt: number;
}

export type LoadStatus = 'none' | 'ok' | 'invalid';

export interface LoadResult<T> {
  status: LoadStatus;
  value: T;
  summary?: string;
  issues?: ValidationIssue[];
  backupKey?: string;
}

export interface AppBootData {
  progress: Progress;
  settings: Settings;
  savedRun: SavedRun | null;
  recovery: RecoveryNotice[];
}

/** Keys exported for tests, diagnostics and the backup/export tooling. */
export const STORAGE_KEYS = {
  progress: PROGRESS_KEY,
  settings: SETTINGS_KEY,
  run: RUN_KEY,
  recovery: RECOVERY_KEYS,
} as const;

const DIFFICULTY_IDS: DifficultyId[] = ['wanderer', 'warden', 'nightmare'];

function makeMapProgress(): MapProgress {
  return { cleared: {}, bestScore: {}, bestWave: 0, endlessBest: 0 };
}

export function defaultProgress(): Progress {
  const maps = {} as Record<MapId, MapProgress>;
  for (const id of MAP_ORDER) maps[id] = makeMapProgress();
  return { version: 1, maps, tutorialSeen: false, hasSeenManual: false };
}

export function defaultSettings(): Settings {
  return {
    musicVolume: 62,
    sfxVolume: 72,
    muted: false,
    reducedMotion: false,
    damageNumbers: true,
    screenShake: true,
  };
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parseRaw(raw: string): { ok: true; value: unknown } | { ok: false; summary: string } {
  try {
    return { ok: true, value: JSON.parse(raw) as unknown };
  } catch {
    return { ok: false, summary: 'the stored text is not valid JSON' };
  }
}

function recoveryInfo(kind: RecoveryKind, summary: string, issues: ValidationIssue[]): RecoveryNotice {
  return {
    kind,
    summary,
    issues: issues.slice(0, 8),
    backupKey: RECOVERY_KEYS[kind],
    capturedAt: Date.now(),
  };
}

/**
 * Keep a copy of unreadable data before it can ever be replaced. We store the original
 * raw text (not a re-serialised approximation) so it stays recoverable. If a recovery
 * copy of the same raw payload already exists, it is left untouched.
 */
function preserveRecovery(kind: RecoveryKind, raw: string, summary: string, issues: ValidationIssue[]): RecoveryNotice {
  const backupKey = RECOVERY_KEYS[kind];
  let capturedAt = Date.now();
  try {
    const existing = readJson<{ raw?: unknown; capturedAt?: unknown }>(backupKey);
    if (existing && existing.raw === raw && typeof existing.capturedAt === 'number') {
      capturedAt = existing.capturedAt;
    } else {
      writeJson(backupKey, {
        version: 1,
        kind,
        capturedAt,
        summary,
        issues: issues.slice(0, 8),
        raw,
      });
    }
  } catch {
    // LocalStorage unavailable — nothing more we can do, but never throw at boot.
  }
  return { ...recoveryInfo(kind, summary, issues), capturedAt };
}

function invalidateRaw(kind: RecoveryKind, raw: string | null): LoadResult<null> | null {
  if (raw === null) return null;
  const parsed = parseRaw(raw);
  let summary: string;
  let issues: ValidationIssue[];
  if (!parsed.ok) {
    summary = parsed.summary;
    issues = [{ path: kind, message: parsed.summary }];
  } else {
    const result =
      kind === 'run'
        ? validateSavedRun(parsed.value)
        : kind === 'progress'
          ? validateProgressData(parsed.value)
          : validateSettingsData(parsed.value);
    if (result.ok) return null;
    summary = result.summary;
    issues = result.issues;
  }
  const notice = preserveRecovery(kind, raw, summary, issues);
  return { status: 'invalid', value: null, summary, issues, backupKey: notice.backupKey };
}

/** Before overwriting/clearing a key, preserve it if the current content is unreadable. */
function protectExisting(kind: RecoveryKind): void {
  const key = kind === 'run' ? RUN_KEY : kind === 'progress' ? PROGRESS_KEY : SETTINGS_KEY;
  const raw = readRaw(key);
  if (raw === null) return;
  const invalid = invalidateRaw(kind, raw);
  void invalid;
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable or full — the game still works for this session.
  }
}

export function loadProgress(): Progress {
  return loadProgressResult().value;
}

/** Strictly validate progress; invalid data is preserved as a recovery backup. */
export function loadProgressResult(): LoadResult<Progress> {
  const fallback = defaultProgress();
  const raw = readRaw(PROGRESS_KEY);
  if (raw === null) return { status: 'none', value: fallback };
  const parsed = parseRaw(raw);
  if (!parsed.ok) {
    const notice = preserveRecovery('progress', raw, parsed.summary, [{ path: 'progress', message: parsed.summary }]);
    return { status: 'invalid', value: fallback, summary: parsed.summary, issues: notice.issues, backupKey: notice.backupKey };
  }
  const result = validateProgressData(parsed.value);
  if (!result.ok) {
    const notice = preserveRecovery('progress', raw, result.summary, result.issues);
    return { status: 'invalid', value: fallback, summary: result.summary, issues: result.issues, backupKey: notice.backupKey };
  }
  return { status: 'ok', value: result.value };
}

export function saveProgress(progress: Progress): void {
  protectExisting('progress');
  writeJson(PROGRESS_KEY, progress);
}

export function loadSettings(): Settings {
  return loadSettingsResult().value;
}

/** Strictly validate settings; invalid data is preserved as a recovery backup. */
export function loadSettingsResult(): LoadResult<Settings> {
  const fallback = defaultSettings();
  const raw = readRaw(SETTINGS_KEY);
  if (raw === null) return { status: 'none', value: fallback };
  const parsed = parseRaw(raw);
  if (!parsed.ok) {
    const notice = preserveRecovery('settings', raw, parsed.summary, [{ path: 'settings', message: parsed.summary }]);
    return { status: 'invalid', value: fallback, summary: parsed.summary, issues: notice.issues, backupKey: notice.backupKey };
  }
  const result = validateSettingsData(parsed.value);
  if (!result.ok) {
    const notice = preserveRecovery('settings', raw, result.summary, result.issues);
    return { status: 'invalid', value: fallback, summary: result.summary, issues: result.issues, backupKey: notice.backupKey };
  }
  return { status: 'ok', value: result.value };
}

export function saveSettings(settings: Settings): void {
  protectExisting('settings');
  writeJson(SETTINGS_KEY, settings);
}

export function loadSavedRun(): SavedRun | null {
  return loadSavedRunResult().value;
}

/**
 * Validate a saved run completely before it can reach the engine. Invalid data is kept
 * untouched in its original key and copied to a recovery key; `null` means "nothing to
 * resume", never "the data was deleted".
 */
export function loadSavedRunResult(): LoadResult<SavedRun | null> {
  const raw = readRaw(RUN_KEY);
  if (raw === null) return { status: 'none', value: null };
  const parsed = parseRaw(raw);
  if (!parsed.ok) {
    const notice = preserveRecovery('run', raw, parsed.summary, [{ path: 'savedRun', message: parsed.summary }]);
    return { status: 'invalid', value: null, summary: parsed.summary, issues: notice.issues, backupKey: notice.backupKey };
  }
  const result = validateSavedRun(parsed.value);
  if (!result.ok) {
    const notice = preserveRecovery('run', raw, result.summary, result.issues);
    return { status: 'invalid', value: null, summary: result.summary, issues: result.issues, backupKey: notice.backupKey };
  }
  return { status: 'ok', value: result.value };
}

/** Load everything the app needs at boot, including human-readable recovery notices. */
export function loadAppData(): AppBootData {
  const progress = loadProgressResult();
  const settings = loadSettingsResult();
  const run = loadSavedRunResult();
  const recovery: RecoveryNotice[] = [];
  const collect = (kind: RecoveryKind, result: LoadResult<unknown>) => {
    if (result.status === 'invalid' && result.summary) {
      recovery.push(recoveryInfo(kind, result.summary, result.issues ?? []));
    }
  };
  collect('progress', progress);
  collect('settings', settings);
  collect('run', run);
  return { progress: progress.value, settings: settings.value, savedRun: run.value, recovery };
}

/** Raw original of the most recent recovery backup for a category, if any. */
export function getRecoveryBackup(kind: RecoveryKind): string | null {
  try {
    const entry = readJson<{ raw?: unknown }>(RECOVERY_KEYS[kind]);
    return typeof entry?.raw === 'string' ? entry.raw : null;
  } catch {
    return null;
  }
}

export function clearRecoveryBackup(kind: RecoveryKind): void {
  try {
    localStorage.removeItem(RECOVERY_KEYS[kind]);
  } catch {
    // ignore
  }
}

export function saveRun(state: GameState): void {
  if (state.phase !== 'prep' && state.phase !== 'combat') {
    clearSavedRun();
    return;
  }
  protectExisting('run');
  // Do not persist transient queued events.
  const clean: GameState = { ...state, events: [] };
  writeJson(RUN_KEY, { version: 1, state: clean, savedAt: Date.now() } satisfies SavedRun);
}

export function clearSavedRun(): void {
  protectExisting('run');
  try {
    localStorage.removeItem(RUN_KEY);
  } catch {
    // ignore
  }
}

/** A map unlocks when the previous one has been cleared on any difficulty. */
export function isMapUnlocked(progress: Progress, mapId: MapId): boolean {
  const map = MAPS[mapId];
  if (!map.unlockAfter) return true;
  return DIFFICULTY_IDS.some((d) => progress.maps[map.unlockAfter as MapId]?.cleared[d]);
}

export function isMapCleared(progress: Progress, mapId: MapId): boolean {
  return DIFFICULTY_IDS.some((d) => progress.maps[mapId]?.cleared[d]);
}

export function bestScoreFor(progress: Progress, mapId: MapId, difficulty?: DifficultyId): number {
  const rec = progress.maps[mapId];
  if (!rec) return 0;
  if (difficulty) return rec.bestScore[difficulty] ?? 0;
  return Math.max(0, ...DIFFICULTY_IDS.map((d) => rec.bestScore[d] ?? 0));
}

/** Merge a finished (or abandoned-in-endless) run into persistent progress. */
export function recordRun(progress: Progress, state: GameState): RunRecordResult {
  const mapId = state.mapId;
  const difficulty = state.difficulty;
  const score = Math.round(state.stats.score);
  const prev = progress.maps[mapId] ?? makeMapProgress();
  const nextMaps: Record<MapId, MapProgress> = { ...progress.maps };
  const nextRec: MapProgress = {
    cleared: { ...prev.cleared },
    bestScore: { ...prev.bestScore },
    bestWave: prev.bestWave,
    endlessBest: prev.endlessBest,
  };

  let newBestScore = false;
  let newBestWave = false;
  let newEndlessBest = false;

  if (score > 0 && score > (nextRec.bestScore[difficulty] ?? 0)) {
    nextRec.bestScore[difficulty] = score;
    newBestScore = true;
  }

  if (state.endless) {
    const cleared = state.stats.wavesCleared;
    if (cleared > nextRec.endlessBest) {
      nextRec.endlessBest = cleared;
      newEndlessBest = true;
    }
  } else if (state.phase === 'victory') {
    nextRec.cleared[difficulty] = true;
    if (nextRec.bestWave < 20) {
      nextRec.bestWave = 20;
      newBestWave = prev.bestWave < 20;
    }
  } else {
    if (state.stats.wavesCleared > nextRec.bestWave) {
      nextRec.bestWave = state.stats.wavesCleared;
      newBestWave = true;
    }
  }

  nextMaps[mapId] = nextRec;

  // Determine whether finishing this map unlocked a new one.
  const beforeUnlocked = new Set(MAP_ORDER.filter((id) => isMapUnlocked(progress, id)));
  const progressBefore: Progress = { ...progress, maps: nextMaps };
  const newlyUnlocked = MAP_ORDER.find((id) => !beforeUnlocked.has(id) && isMapUnlocked(progressBefore, id));

  return {
    progress: progressBefore,
    newBestScore,
    newBestWave,
    newEndlessBest,
    unlockedMap: newlyUnlocked ?? null,
  };
}
