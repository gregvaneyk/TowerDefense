import type { DifficultyId, GameState, MapId } from '../game/types';
import { MAPS, MAP_ORDER } from '../game/maps';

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

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable or full — the game still works for this session.
  }
}

function clampVolume(value: unknown, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function loadProgress(): Progress {
  const fallback = defaultProgress();
  const raw = readJson<Partial<Progress>>(PROGRESS_KEY);
  if (!raw || raw.version !== 1) return fallback;
  const maps = {} as Record<MapId, MapProgress>;
  for (const id of MAP_ORDER) {
    const src = raw.maps?.[id];
    const dst = makeMapProgress();
    if (src) {
      for (const d of DIFFICULTY_IDS) {
        if (src.cleared?.[d]) dst.cleared[d] = true;
        const score = src.bestScore?.[d];
        if (typeof score === 'number' && Number.isFinite(score) && score > 0) dst.bestScore[d] = Math.round(score);
      }
      if (typeof src.bestWave === 'number' && Number.isFinite(src.bestWave)) {
        dst.bestWave = Math.max(0, Math.min(999, Math.floor(src.bestWave)));
      }
      if (typeof src.endlessBest === 'number' && Number.isFinite(src.endlessBest)) {
        dst.endlessBest = Math.max(0, Math.floor(src.endlessBest));
      }
    }
    maps[id] = dst;
  }
  return {
    version: 1,
    maps,
    tutorialSeen: Boolean(raw.tutorialSeen),
    hasSeenManual: Boolean(raw.hasSeenManual),
  };
}

export function saveProgress(progress: Progress): void {
  writeJson(PROGRESS_KEY, progress);
}

export function loadSettings(): Settings {
  const fallback = defaultSettings();
  const raw = readJson<Partial<Settings>>(SETTINGS_KEY);
  if (!raw) return fallback;
  return {
    musicVolume: clampVolume(raw.musicVolume, fallback.musicVolume),
    sfxVolume: clampVolume(raw.sfxVolume, fallback.sfxVolume),
    muted: Boolean(raw.muted),
    reducedMotion: Boolean(raw.reducedMotion),
    damageNumbers: raw.damageNumbers !== false,
    screenShake: raw.screenShake !== false,
  };
}

export function saveSettings(settings: Settings): void {
  writeJson(SETTINGS_KEY, settings);
}

export function loadSavedRun(): SavedRun | null {
  const raw = readJson<SavedRun>(RUN_KEY);
  if (!raw || raw.version !== 1 || !raw.state) return null;
  const st = raw.state;
  if (st.version !== 1) return null;
  if (!MAPS[st.mapId]) return null;
  if (!DIFFICULTY_IDS.includes(st.difficulty)) return null;
  if (st.phase !== 'prep' && st.phase !== 'combat') return null;
  if (!Array.isArray(st.towers) || !Array.isArray(st.enemies)) return null;
  return raw;
}

export function saveRun(state: GameState): void {
  if (state.phase !== 'prep' && state.phase !== 'combat') {
    clearSavedRun();
    return;
  }
  // Do not persist transient queued events.
  const clean: GameState = { ...state, events: [] };
  writeJson(RUN_KEY, { version: 1, state: clean, savedAt: Date.now() } satisfies SavedRun);
}

export function clearSavedRun(): void {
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
