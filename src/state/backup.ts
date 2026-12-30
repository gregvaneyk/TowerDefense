/**
 * Versioned player-data backup (progress + settings + current saved run).
 *
 * Export/import is intentionally strict and reversible:
 *  - exports contain only local game data (no credentials, no identifiers);
 *  - imports are fully validated before any storage is touched;
 *  - the current raw data is copied to a `pre-import` backup before replacement;
 *  - the UI must show a summary and get explicit confirmation before `applyBackup`.
 */
import {
  validateProgressData,
  validateSavedRun,
  validateSettingsData,
  type ValidationIssue,
  type ValidationResult,
} from './saveValidation';
import {
  STORAGE_KEYS,
  clearSavedRun,
  defaultProgress,
  defaultSettings,
  saveProgress,
  saveRun,
  saveSettings,
  type Progress,
  type SavedRun,
  type Settings,
} from './storage';
import { DIFFICULTIES, MAPS, MAP_ORDER } from '../game/data';

export const BACKUP_FORMAT = 'frostfall-backup' as const;
export const BACKUP_VERSION = 1 as const;
export const PRE_IMPORT_BACKUP_KEY = 'frostfall.preImportBackup.v1';

export interface BackupData {
  progress: Progress;
  settings: Settings;
  savedRun: SavedRun | null;
}

export interface FrostfallBackup extends BackupData {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  app: string;
}

export interface BackupSummary {
  mapsHeld: number;
  mapsTotal: number;
  heldLabels: string[];
  bestScore: number;
  endlessBest: number;
  hasSavedRun: boolean;
  savedRunLabel: string | null;
  settingsSummary: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Build the export bundle from current in-memory data. */
export function createBackup(progress: Progress, settings: Settings, savedRun: SavedRun | null, now = new Date()): FrostfallBackup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    app: 'Frostfall: The Last Bastion',
    exportedAt: now.toISOString(),
    progress,
    settings,
    savedRun,
  };
}

export function serializeBackup(progress: Progress, settings: Settings, savedRun: SavedRun | null): string {
  return JSON.stringify(createBackup(progress, settings, savedRun), null, 2) + '\n';
}

function issue(issues: ValidationIssue[], path: string, message: string): void {
  issues.push({ path, message });
}

function summarizeFailure(issues: ValidationIssue[]): string {
  const first = issues[0];
  if (!first) return 'Invalid backup file';
  return `${first.path ? `${first.path}: ` : ''}${first.message}${issues.length > 1 ? ` (and ${issues.length - 1} more)` : ''}`;
}

/** Strictly validate an imported JSON string. Returns a normalised bundle or precise issues. */
export function parseBackup(rawText: string): ValidationResult<FrostfallBackup> {
  const issues: ValidationIssue[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText) as unknown;
  } catch {
    issue(issues, 'file', 'is not valid JSON — choose a Frostfall backup file exported from Settings');
    return { ok: false, issues, summary: summarizeFailure(issues) };
  }
  if (!isRecord(parsed)) {
    issue(issues, 'backup', 'must be a JSON object');
    return { ok: false, issues, summary: summarizeFailure(issues) };
  }
  if (parsed.format !== BACKUP_FORMAT) {
    issue(issues, 'format', `is not a Frostfall backup (expected "${BACKUP_FORMAT}")`);
  }
  if (parsed.version !== BACKUP_VERSION) {
    issue(issues, 'version', `unsupported backup version ${String(parsed.version)} (expected ${BACKUP_VERSION})`);
  }
  if (parsed.exportedAt !== undefined && typeof parsed.exportedAt !== 'string') {
    issue(issues, 'exportedAt', 'must be an ISO date string');
  }
  if (parsed.app !== undefined && typeof parsed.app !== 'string') {
    issue(issues, 'app', 'must be a string');
  }
  if (parsed.progress === undefined) {
    issue(issues, 'progress', 'is missing');
  } else {
    const result = validateProgressData(parsed.progress);
    if (!result.ok) {
      for (const item of result.issues) issue(issues, `progress.${item.path}`, item.message);
    }
  }
  if (parsed.settings === undefined) {
    issue(issues, 'settings', 'is missing');
  } else {
    const result = validateSettingsData(parsed.settings);
    if (!result.ok) {
      for (const item of result.issues) issue(issues, `settings.${item.path}`, item.message);
    }
  }
  if (parsed.savedRun !== null && parsed.savedRun !== undefined) {
    const result = validateSavedRun(parsed.savedRun);
    if (!result.ok) {
      for (const item of result.issues) issue(issues, `savedRun.${item.path}`, item.message);
    }
  }
  if (issues.length > 0) {
    return { ok: false, issues: issues.slice(0, 40), summary: summarizeFailure(issues) };
  }
  const progress = validateProgressData(parsed.progress);
  const settings = validateSettingsData(parsed.settings);
  const savedRun = parsed.savedRun === null || parsed.savedRun === undefined ? null : validateSavedRun(parsed.savedRun);
  if (!progress.ok || !settings.ok || (savedRun !== null && !savedRun.ok)) {
    return { ok: false, issues: [{ path: 'backup', message: 'could not be normalised' }], summary: 'Backup could not be normalised' };
  }
  return {
    ok: true,
    issues: [],
    value: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      app: typeof parsed.app === 'string' ? parsed.app : 'Frostfall: The Last Bastion',
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date(0).toISOString(),
      progress: progress.value,
      settings: settings.value,
      savedRun: savedRun === null ? null : savedRun.value,
    },
  };
}

/** Human-readable summary for the pre-import confirmation dialog. */
export function summarizeBackup(data: BackupData): BackupSummary {
  const held = MAP_ORDER.filter((id) => Object.values(data.progress.maps[id]?.cleared ?? {}).some(Boolean));
  let bestScore = 0;
  let endlessBest = 0;
  for (const id of MAP_ORDER) {
    const record = data.progress.maps[id];
    for (const value of Object.values(record.bestScore)) bestScore = Math.max(bestScore, value ?? 0);
    endlessBest = Math.max(endlessBest, record.endlessBest ?? 0);
  }
  const run = data.savedRun;
  const savedRunLabel = run
    ? `${MAPS[run.state.mapId].name} · ${DIFFICULTIES[run.state.difficulty].name} · Wave ${run.state.wave} · ${run.state.lives}/${run.state.maxLives} lives`
    : null;
  return {
    mapsHeld: held.length,
    mapsTotal: MAP_ORDER.length,
    heldLabels: held.map((id) => MAPS[id].name),
    bestScore,
    endlessBest,
    hasSavedRun: Boolean(run),
    savedRunLabel,
    settingsSummary: `music ${data.settings.musicVolume}% · effects ${data.settings.sfxVolume}%${data.settings.muted ? ' · muted' : ''}`,
  };
}

/**
 * Copy the current raw storage values to a pre-import backup before an import replaces them.
 * The copy includes unreadable raw strings verbatim, so nothing already present is lost.
 */
export function preservePreImportBackup(): boolean {
  try {
    const keys = [STORAGE_KEYS.progress, STORAGE_KEYS.settings, STORAGE_KEYS.run];
    const raw: Record<string, string | null> = {};
    let any = false;
    for (const key of keys) {
      const value = localStorage.getItem(key);
      raw[key] = value;
      if (value !== null) any = true;
    }
    if (!any) return false;
    localStorage.setItem(
      PRE_IMPORT_BACKUP_KEY,
      JSON.stringify({
        version: 1,
        capturedAt: new Date().toISOString(),
        note: 'Automatic copy of local data made immediately before a user-confirmed backup import.',
        raw,
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export interface ApplyBackupResult {
  ok: boolean;
  error?: string;
  preImportBackupSaved: boolean;
}

/** Replace local progress/settings/run with a validated import. Call only after user confirmation. */
export function applyBackup(backup: FrostfallBackup): ApplyBackupResult {
  const check = parseBackup(JSON.stringify(backup));
  if (!check.ok) return { ok: false, error: check.summary, preImportBackupSaved: false };
  const preImportBackupSaved = preservePreImportBackup();
  try {
    saveProgress(check.value.progress);
    saveSettings(check.value.settings);
    if (check.value.savedRun) {
      // Preserve the original savedAt value; events are transient and should be empty.
      saveRun(check.value.savedRun.state);
    } else {
      clearSavedRun();
    }
    return { ok: true, preImportBackupSaved };
  } catch {
    return { ok: false, error: 'The imported data could not be written to local storage.', preImportBackupSaved };
  }
}

/** Latest automatic pre-import backup (for diagnostics or future recovery UI). */
export function getPreImportBackup(): { capturedAt: string; raw: Record<string, string | null> } | null {
  try {
    const raw = localStorage.getItem(PRE_IMPORT_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { capturedAt?: unknown; raw?: unknown };
    if (typeof parsed.capturedAt !== 'string' || !isRecord(parsed.raw)) return null;
    return { capturedAt: parsed.capturedAt, raw: parsed.raw as Record<string, string | null> };
  } catch {
    return null;
  }
}

// Re-export defaults for tests/import consumers that build a starting backup.
export { defaultProgress, defaultSettings };
