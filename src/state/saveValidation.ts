/**
 * Runtime validation for everything Frostfall loads back from localStorage.
 *
 * The simulation must never receive partial or corrupted state: a syntactically valid JSON
 * blob with a missing `abilities` object used to pass `loadSavedRun()` and then crash the
 * game loop. These validators are deliberately explicit and dependency-free, and they
 * return normalised values for known legacy shapes (e.g. pre-expansion progress without
 * the newer maps) instead of throwing.
 */
import {
  ABILITIES,
  ABILITY_ORDER,
  DIFFICULTY_ORDER,
  ENEMIES,
  MAPS,
  MAP_ORDER,
  TOWER_ORDER,
  TOWERS,
} from '../game/data';
import type {
  AbilityId,
  DifficultyId,
  Enemy,
  EnemyType,
  GameState,
  MapId,
  MasteryId,
  PendingStrike,
  SpawnItem,
  TargetingMode,
  Tower,
} from '../game/types';
import type { MapProgress, Progress, SavedRun, Settings } from './storage';

export interface ValidationIssue {
  path: string;
  message: string;
}

export type ValidationResult<T> =
  | { ok: true; value: T; issues: [] }
  | { ok: false; issues: ValidationIssue[]; summary: string };

const MAX_ISSUES = 40;
const MAX_INT = 2_147_483_647;
const MAX_STAT = 1_000_000_000_000;

const DIFFICULTY_IDS = new Set<string>(DIFFICULTY_ORDER);
const MAP_IDS = new Set<string>(MAP_ORDER);
const TOWER_IDS = new Set<string>(TOWER_ORDER);
const ENEMY_IDS = new Set<string>(Object.keys(ENEMIES));
const ABILITY_IDS = new Set<string>(ABILITY_ORDER);
const TARGETING_MODES = new Set<string>(['first', 'last', 'strong', 'near']);

type Rec = Record<string, unknown>;

function isRecord(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

interface Issues {
  list: ValidationIssue[];
  capped: boolean;
}

function makeIssues(): Issues {
  return { list: [], capped: false };
}

function add(issues: Issues, path: string, message: string): void {
  if (issues.list.length >= MAX_ISSUES) {
    issues.capped = true;
    return;
  }
  issues.list.push({ path, message });
}

function finish<T>(issues: Issues, value: unknown): ValidationResult<T> {
  if (issues.list.length === 0 && value !== null) {
    return { ok: true, value: value as T, issues: [] };
  }
  const first = issues.list[0] ?? { path: '', message: 'Unknown validation failure' };
  const extra = issues.list.length - 1 + (issues.capped ? 1 : 0);
  const summary = `${first.path ? `${first.path}: ` : ''}${first.message}${extra > 0 ? ` (and ${extra} more)` : ''}`;
  return { ok: false, issues: issues.list, summary };
}

function requireNumber(
  issues: Issues,
  parent: Rec,
  key: string,
  path: string,
  opts: { min?: number; max?: number; integer?: boolean } = {},
): number | null {
  const value = parent[key];
  if (!isFiniteNumber(value)) {
    add(issues, `${path}.${key}`, value === undefined ? 'is missing' : 'must be a finite number');
    return null;
  }
  if (opts.integer && !Number.isInteger(value)) {
    add(issues, `${path}.${key}`, 'must be an integer');
    return null;
  }
  const min = opts.min ?? -Number.MAX_SAFE_INTEGER;
  const max = opts.max ?? Number.MAX_SAFE_INTEGER;
  if (value < min || value > max) {
    add(issues, `${path}.${key}`, `must be between ${min} and ${max}`);
    return null;
  }
  return value;
}

function requireInt(
  issues: Issues,
  parent: Rec,
  key: string,
  path: string,
  min: number,
  max: number,
): number | null {
  return requireNumber(issues, parent, key, path, { min, max, integer: true });
}

function requireBool(issues: Issues, parent: Rec, key: string, path: string): boolean | null {
  const value = parent[key];
  if (typeof value !== 'boolean') {
    add(issues, `${path}.${key}`, value === undefined ? 'is missing' : 'must be a boolean');
    return null;
  }
  return value;
}

function requireString(issues: Issues, parent: Rec, key: string, path: string): string | null {
  const value = parent[key];
  if (typeof value !== 'string') {
    add(issues, `${path}.${key}`, value === undefined ? 'is missing' : 'must be a string');
    return null;
  }
  return value;
}

function requireOneOf<T extends string>(
  issues: Issues,
  parent: Rec,
  key: string,
  path: string,
  allowed: Set<string>,
  label: string,
): T | null {
  const value = parent[key];
  if (typeof value !== 'string' || !allowed.has(value)) {
    add(issues, `${path}.${key}`, value === undefined ? 'is missing' : `must be a valid ${label}`);
    return null;
  }
  return value as T;
}

function requireArray(issues: Issues, parent: Rec, key: string, path: string, maxLength: number): unknown[] | null {
  const value = parent[key];
  if (!Array.isArray(value)) {
    add(issues, `${path}.${key}`, value === undefined ? 'is missing' : 'must be an array');
    return null;
  }
  if (value.length > maxLength) {
    add(issues, `${path}.${key}`, `contains too many entries (maximum ${maxLength})`);
    return null;
  }
  return value;
}

function requireRecord(issues: Issues, parent: Rec, key: string, path: string): Rec | null {
  const value = parent[key];
  if (!isRecord(value)) {
    add(issues, `${path}.${key}`, value === undefined ? 'is missing' : 'must be an object');
    return null;
  }
  return value;
}

// ---------------------------------------------------------------------------
// GameState
// ---------------------------------------------------------------------------

function validateTower(issues: Issues, raw: unknown, index: number, mapId: MapId): Tower | null {
  const path = `state.towers[${index}]`;
  if (!isRecord(raw)) {
    add(issues, path, 'must be an object');
    return null;
  }
  const before = issues.list.length;
  requireInt(issues, raw, 'id', path, 1, MAX_INT);
  const type = requireOneOf<Tower['type']>(issues, raw, 'type', path, TOWER_IDS, 'tower type');
  const level = requireInt(issues, raw, 'level', path, 1, 4);
  const masteryRaw = raw.mastery;
  let mastery: MasteryId | null = null;
  if (masteryRaw === null) {
    mastery = null;
  } else if (masteryRaw === 'a' || masteryRaw === 'b') {
    mastery = masteryRaw;
  } else {
    add(issues, `${path}.mastery`, masteryRaw === undefined ? 'is missing' : "must be 'a', 'b' or null");
  }
  if (level !== null && masteryRaw !== undefined) {
    if (level === 4 && mastery === null) add(issues, `${path}.mastery`, 'a mastery is required at level 4');
    if (level < 4 && mastery !== null) add(issues, `${path}.mastery`, 'must be null below level 4');
  }
  const map = MAPS[mapId];
  requireNumber(issues, raw, 'x', path, { min: 0, max: map.width });
  requireNumber(issues, raw, 'y', path, { min: 0, max: map.height });
  requireInt(issues, raw, 'cellX', path, 0, map.cols - 1);
  requireInt(issues, raw, 'cellY', path, 0, map.rows - 1);
  requireOneOf<TargetingMode>(issues, raw, 'targeting', path, TARGETING_MODES, 'targeting mode');
  requireNumber(issues, raw, 'cooldown', path, { min: 0, max: 3600 });
  requireNumber(issues, raw, 'angle', path, { min: -1e6, max: 1e6 });
  requireNumber(issues, raw, 'totalSpent', path, { min: 0, max: MAX_STAT });
  requireNumber(issues, raw, 'damageDone', path, { min: 0, max: MAX_STAT });
  requireInt(issues, raw, 'kills', path, 0, MAX_INT);
  requireInt(issues, raw, 'shots', path, 0, MAX_INT);
  requireInt(issues, raw, 'attackCounter', path, 0, MAX_INT);
  requireNumber(issues, raw, 'lastShotAt', path, { min: -1, max: 1e12 });
  requireNumber(issues, raw, 'builtAt', path, { min: 0, max: 1e12 });
  if (type !== null && !TOWERS[type]) add(issues, `${path}.type`, 'is not a known tower type');
  return issues.list.length === before ? (raw as unknown as Tower) : null;
}

function validateEnemy(issues: Issues, raw: unknown, index: number, mapId: MapId): Enemy | null {
  const path = `state.enemies[${index}]`;
  if (!isRecord(raw)) {
    add(issues, path, 'must be an object');
    return null;
  }
  const before = issues.list.length;
  const map = MAPS[mapId];
  requireInt(issues, raw, 'id', path, 1, MAX_INT);
  requireOneOf<EnemyType>(issues, raw, 'type', path, ENEMY_IDS, 'enemy type');
  const hp = requireNumber(issues, raw, 'hp', path, { min: 0, max: 1e12 });
  const maxHp = requireNumber(issues, raw, 'maxHp', path, { min: 0.0001, max: 1e12 });
  if (hp !== null && maxHp !== null && hp > maxHp + 1e-6) {
    add(issues, `${path}.hp`, 'cannot exceed maxHp');
  }
  const alive = requireBool(issues, raw, 'alive', path);
  if (alive === true && hp !== null && hp <= 0) {
    add(issues, `${path}.hp`, 'must be positive for a living enemy');
  }
  requireNumber(issues, raw, 'distance', path, { min: 0, max: map.pathLength + 200 });
  requireNumber(issues, raw, 'x', path, { min: -500, max: map.width + 500 });
  requireNumber(issues, raw, 'y', path, { min: -500, max: map.height + 500 });
  requireNumber(issues, raw, 'angle', path, { min: -1e6, max: 1e6 });
  requireNumber(issues, raw, 'laneOffset', path, { min: -100, max: 100 });
  requireNumber(issues, raw, 'baseSpeed', path, { min: 0, max: 2000 });
  requireNumber(issues, raw, 'slowPct', path, { min: 0, max: 1 });
  requireNumber(issues, raw, 'slowUntil', path, { min: 0, max: 1e12 });
  requireNumber(issues, raw, 'stunUntil', path, { min: 0, max: 1e12 });
  requireNumber(issues, raw, 'burnDps', path, { min: 0, max: 1e7 });
  requireNumber(issues, raw, 'burnUntil', path, { min: 0, max: 1e12 });
  requireNumber(issues, raw, 'poisonDps', path, { min: 0, max: 1e7 });
  requireNumber(issues, raw, 'poisonUntil', path, { min: 0, max: 1e12 });
  requireNumber(issues, raw, 'cursePct', path, { min: 0, max: 10 });
  requireNumber(issues, raw, 'curseUntil', path, { min: 0, max: 1e12 });
  requireNumber(issues, raw, 'wardShredPct', path, { min: 0, max: 1 });
  requireNumber(issues, raw, 'wardShredUntil', path, { min: 0, max: 1e12 });
  requireNumber(issues, raw, 'auraSlowPct', path, { min: 0, max: 1 });
  requireBool(issues, raw, 'enraged', path);
  requireInt(issues, raw, 'summonsDone', path, 0, 100);
  requireNumber(issues, raw, 'hitUntil', path, { min: 0, max: 1e12 });
  requireNumber(issues, raw, 'spawnedAt', path, { min: 0, max: 1e12 });
  return issues.list.length === before ? (raw as unknown as Enemy) : null;
}

function validatePendingStrike(issues: Issues, raw: unknown, index: number, mapId: MapId): PendingStrike | null {
  const path = `state.pendingStrikes[${index}]`;
  if (!isRecord(raw)) {
    add(issues, path, 'must be an object');
    return null;
  }
  const before = issues.list.length;
  const map = MAPS[mapId];
  requireInt(issues, raw, 'id', path, 1, MAX_INT);
  requireOneOf<AbilityId>(issues, raw, 'abilityId', path, ABILITY_IDS, 'ability');
  requireNumber(issues, raw, 'x', path, { min: 0, max: map.width });
  requireNumber(issues, raw, 'y', path, { min: 0, max: map.height });
  requireNumber(issues, raw, 'radius', path, { min: 0.01, max: 1000 });
  requireNumber(issues, raw, 'at', path, { min: 0, max: 1e12 });
  requireNumber(issues, raw, 'damage', path, { min: 0, max: 1e9 });
  requireNumber(issues, raw, 'slowPct', path, { min: 0, max: 1 });
  requireNumber(issues, raw, 'slowDuration', path, { min: 0, max: 120 });
  return issues.list.length === before ? (raw as unknown as PendingStrike) : null;
}

function validateSpawnItem(issues: Issues, raw: unknown, index: number): SpawnItem | null {
  const path = `state.spawnQueue[${index}]`;
  if (!isRecord(raw)) {
    add(issues, path, 'must be an object');
    return null;
  }
  const before = issues.list.length;
  requireOneOf<EnemyType>(issues, raw, 'type', path, ENEMY_IDS, 'enemy type');
  requireNumber(issues, raw, 'at', path, { min: 0, max: 1e12 });
  requireInt(issues, raw, 'slot', path, 0, 1_000_000);
  return issues.list.length === before ? (raw as unknown as SpawnItem) : null;
}

function validateStats(issues: Issues, raw: unknown): void {
  const path = 'state.stats';
  if (!isRecord(raw)) {
    add(issues, path, raw === undefined ? 'is missing' : 'must be an object');
    return;
  }
  for (const key of ['enemiesKilled', 'bossesSlain', 'leaks', 'livesLost', 'goldEarned', 'goldSpent', 'towersBuilt', 'wavesCleared']) {
    requireInt(issues, raw, key, path, 0, MAX_INT);
  }
  for (const key of ['damageDealt', 'score']) {
    requireNumber(issues, raw, key, path, { min: 0, max: MAX_STAT });
  }
}

function validateEvents(issues: Issues, raw: unknown): void {
  const events = requireArray(issues, { events: raw }, 'events', 'state', 5000);
  if (!events) return;
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    if (!isRecord(event) || typeof event.type !== 'string') {
      add(issues, `state.events[${i}]`, 'must be an object with a string type');
      if (issues.list.length >= MAX_ISSUES) break;
    }
  }
}

/** Validate a live run state (prep/combat) as persisted in `GameState`. */
export function validateGameState(raw: unknown): ValidationResult<GameState> {
  const issues = makeIssues();
  if (!isRecord(raw)) {
    add(issues, 'state', 'must be an object');
    return finish(issues, null);
  }
  if (raw.version !== 1) add(issues, 'state.version', `unsupported state version ${String(raw.version)} (expected 1)`);
  const mapId = requireOneOf<MapId>(issues, raw, 'mapId', 'state', MAP_IDS, 'map');
  requireOneOf<DifficultyId>(issues, raw, 'difficulty', 'state', DIFFICULTY_IDS, 'difficulty');
  const phase = requireOneOf<'prep' | 'combat'>(issues, raw, 'phase', 'state', new Set(['prep', 'combat']), 'active phase');
  const endless = requireBool(issues, raw, 'endless', 'state');
  const wave = requireInt(issues, raw, 'wave', 'state', 1, 9999);
  if (wave !== null && endless !== null) {
    if (endless && wave < 21) add(issues, 'state.wave', 'must be at least 21 during an endless run');
    if (!endless && wave > 20) add(issues, 'state.wave', 'cannot exceed 20 outside endless mode');
  }
  requireNumber(issues, raw, 'prepTimer', 'state', { min: 0, max: 3600 });
  requireNumber(issues, raw, 'prepDuration', 'state', { min: 0, max: 3600 });
  requireNumber(issues, raw, 'time', 'state', { min: 0, max: 1e12 });
  requireNumber(issues, raw, 'waveTime', 'state', { min: 0, max: 1e12 });
  requireInt(issues, raw, 'gold', 'state', 0, MAX_INT);
  const maxLives = requireInt(issues, raw, 'maxLives', 'state', 1, 999);
  const lives = requireInt(issues, raw, 'lives', 'state', 1, 999);
  if (lives !== null && maxLives !== null && lives > maxLives) add(issues, 'state.lives', 'cannot exceed maxLives');
  const nextEnemyId = requireInt(issues, raw, 'nextEnemyId', 'state', 1, MAX_INT);
  const nextTowerId = requireInt(issues, raw, 'nextTowerId', 'state', 1, MAX_INT);
  const nextStrikeId = requireInt(issues, raw, 'nextStrikeId', 'state', 1, MAX_INT);
  requireNumber(issues, raw, 'rallyUntil', 'state', { min: 0, max: 1e12 });
  const startedAt = requireNumber(issues, raw, 'startedAt', 'state', { min: 0, max: 1e12 });
  const endedAt = raw.endedAt;
  if (endedAt !== null && !(isFiniteNumber(endedAt) && endedAt >= 0 && endedAt <= 1e12)) {
    add(issues, 'state.endedAt', 'must be null or a valid timestamp');
  }
  if (startedAt === null) {
    // issue already recorded
  }

  const abilities = requireRecord(issues, raw, 'abilities', 'state');
  if (abilities) {
    for (const id of ABILITY_ORDER) {
      requireNumber(issues, abilities, id, 'state.abilities', { min: 0, max: 3600 });
    }
  }

  const towers = requireArray(issues, raw, 'towers', 'state', 1000);
  const enemies = requireArray(issues, raw, 'enemies', 'state', 5000);
  const pendingStrikes = requireArray(issues, raw, 'pendingStrikes', 'state', 200);
  const spawnQueue = requireArray(issues, raw, 'spawnQueue', 'state', 10000);
  validateStats(issues, raw.stats);
  validateEvents(issues, raw.events);

  let safeMapId: MapId = mapId ?? 'frostgate';
  if (mapId !== null && !MAPS[mapId]) {
    add(issues, 'state.mapId', 'does not exist in this build');
    safeMapId = 'frostgate';
  }
  let towerRecords: Tower[] = [];
  if (towers) {
    towerRecords = towers.map((tower, i) => validateTower(issues, tower, i, safeMapId)).filter((t): t is Tower => t !== null);
  }
  let enemyRecords: Enemy[] = [];
  if (enemies) {
    enemyRecords = enemies.map((enemy, i) => validateEnemy(issues, enemy, i, safeMapId)).filter((t): t is Enemy => t !== null);
  }
  let strikeRecords: PendingStrike[] = [];
  if (pendingStrikes) {
    strikeRecords = pendingStrikes
      .map((strike, i) => validatePendingStrike(issues, strike, i, safeMapId))
      .filter((t): t is PendingStrike => t !== null);
  }
  if (spawnQueue) {
    spawnQueue.forEach((item, i) => validateSpawnItem(issues, item, i));
  }

  const uniqueIds = (items: { id: number }[], path: string, label: string) => {
    const seen = new Set<number>();
    for (const item of items) {
      if (seen.has(item.id)) add(issues, path, `duplicate ${label} id ${item.id}`);
      seen.add(item.id);
    }
  };
  if (towerRecords.length === (towers?.length ?? 0)) uniqueIds(towerRecords, 'state.towers', 'tower');
  if (enemyRecords.length === (enemies?.length ?? 0)) uniqueIds(enemyRecords, 'state.enemies', 'enemy');
  if (strikeRecords.length === (pendingStrikes?.length ?? 0)) uniqueIds(strikeRecords, 'state.pendingStrikes', 'pending strike');

  const seenCells = new Set<string>();
  for (const [i, tower] of towerRecords.entries()) {
    const key = `${tower.cellX}:${tower.cellY}`;
    if (seenCells.has(key)) add(issues, `state.towers[${i}]`, 'another tower already occupies that cell');
    seenCells.add(key);
  }
  if (towers && nextTowerId !== null) {
    const maxTowerId = towerRecords.reduce((max, tower) => Math.max(max, tower.id), 0);
    if (nextTowerId <= maxTowerId) add(issues, 'state.nextTowerId', 'must be greater than every existing tower id');
  }
  if (enemies && nextEnemyId !== null) {
    const maxEnemyId = enemyRecords.reduce((max, enemy) => Math.max(max, enemy.id), 0);
    if (nextEnemyId <= maxEnemyId) add(issues, 'state.nextEnemyId', 'must be greater than every existing enemy id');
  }
  if (pendingStrikes && nextStrikeId !== null) {
    const maxStrikeId = strikeRecords.reduce((max, strike) => Math.max(max, strike.id), 0);
    if (nextStrikeId <= maxStrikeId) add(issues, 'state.nextStrikeId', 'must be greater than every pending strike id');
  }
  if (phase !== null) {
    // `prep`/`combat` only; no additional cross-check.
  }
  const finalPhase = (phase ?? 'prep') as GameState['phase'];
  return finish(issues, issues.list.length === 0 ? (raw as unknown as GameState) : null) as ValidationResult<GameState>;
}

// ---------------------------------------------------------------------------
// SavedRun
// ---------------------------------------------------------------------------

export function validateSavedRun(raw: unknown): ValidationResult<SavedRun> {
  const issues = makeIssues();
  if (!isRecord(raw)) {
    add(issues, 'savedRun', 'must be an object');
    return finish(issues, null);
  }
  if (raw.version !== 1) add(issues, 'savedRun.version', `unsupported save version ${String(raw.version)} (expected 1)`);
  requireNumber(issues, raw, 'savedAt', 'savedRun', { min: 0, max: Number.MAX_SAFE_INTEGER });
  if (!isRecord(raw.state)) {
    add(issues, 'savedRun.state', raw.state === undefined ? 'is missing' : 'must be an object');
    return finish(issues, null);
  }
  const stateResult = validateGameState(raw.state);
  if (!stateResult.ok) {
    for (const issue of stateResult.issues) {
      if (issues.list.length < MAX_ISSUES) issues.list.push(issue);
    }
    if (stateResult.issues.length === 0) add(issues, 'savedRun.state', 'is invalid');
  }
  return finish(issues, issues.list.length === 0 ? (raw as unknown as SavedRun) : null);
}

/** Human-friendly summary used in recovery notices. */
export function describeIssues(result: { issues: ValidationIssue[]; summary?: string }): string {
  return result.summary ?? result.issues[0]?.message ?? 'Invalid or incompatible data';
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

function validateMapProgress(issues: Issues, raw: unknown, mapId: MapId): MapProgress | null {
  const path = `maps.${mapId}`;
  if (!isRecord(raw)) {
    add(issues, path, 'must be an object');
    return null;
  }
  const before = issues.list.length;
  const clearedRaw = raw.cleared;
  const scoresRaw = raw.bestScore;
  const cleared: Partial<Record<DifficultyId, boolean>> = {};
  const bestScore: Partial<Record<DifficultyId, number>> = {};
  if (!isRecord(clearedRaw)) {
    add(issues, `${path}.cleared`, clearedRaw === undefined ? 'is missing' : 'must be an object');
  } else {
    for (const difficulty of DIFFICULTY_ORDER) {
      const value = clearedRaw[difficulty];
      if (value === undefined) continue;
      if (typeof value !== 'boolean') add(issues, `${path}.cleared.${difficulty}`, 'must be a boolean');
      else if (value) cleared[difficulty] = true;
    }
  }
  if (!isRecord(scoresRaw)) {
    add(issues, `${path}.bestScore`, scoresRaw === undefined ? 'is missing' : 'must be an object');
  } else {
    for (const difficulty of DIFFICULTY_ORDER) {
      const value = scoresRaw[difficulty];
      if (value === undefined) continue;
      if (!isFiniteNumber(value) || value < 0 || value > MAX_STAT) {
        add(issues, `${path}.bestScore.${difficulty}`, 'must be a non-negative finite number');
      } else if (value > 0) {
        bestScore[difficulty] = Math.round(value);
      }
    }
  }
  const bestWave = requireInt(issues, raw, 'bestWave', path, 0, 9999);
  const endlessBest = requireInt(issues, raw, 'endlessBest', path, 0, 9999);
  if (issues.list.length !== before || bestWave === null || endlessBest === null) return null;
  return { cleared, bestScore, bestWave, endlessBest };
}

export function validateProgressData(raw: unknown): ValidationResult<Progress> {
  const issues = makeIssues();
  if (!isRecord(raw)) {
    add(issues, 'progress', 'must be an object');
    return finish(issues, null);
  }
  if (raw.version !== 1) add(issues, 'progress.version', `unsupported progress version ${String(raw.version)} (expected 1)`);
  if (!isRecord(raw.maps)) {
    add(issues, 'progress.maps', raw.maps === undefined ? 'is missing' : 'must be an object');
    return finish(issues, null);
  }
  const maps = {} as Record<MapId, MapProgress>;
  let valid = true;
  for (const mapId of MAP_ORDER) {
    const entry = raw.maps[mapId];
    if (entry === undefined) {
      // A valid pre-expansion profile simply has no record for the newer passes.
      maps[mapId] = { cleared: {}, bestScore: {}, bestWave: 0, endlessBest: 0 };
      continue;
    }
    const result = validateMapProgress(issues, entry, mapId);
    if (result === null) {
      valid = false;
      maps[mapId] = { cleared: {}, bestScore: {}, bestWave: 0, endlessBest: 0 };
    } else {
      maps[mapId] = result;
    }
  }
  const tutorialSeen = raw.tutorialSeen;
  const hasSeenManual = raw.hasSeenManual;
  if (tutorialSeen !== undefined && typeof tutorialSeen !== 'boolean') {
    add(issues, 'progress.tutorialSeen', 'must be a boolean');
    valid = false;
  }
  if (hasSeenManual !== undefined && typeof hasSeenManual !== 'boolean') {
    add(issues, 'progress.hasSeenManual', 'must be a boolean');
    valid = false;
  }
  void valid;
  return finish(
    issues,
    issues.list.length === 0
      ? {
          version: 1,
          maps,
          tutorialSeen: tutorialSeen === true,
          hasSeenManual: hasSeenManual === true,
        }
      : null,
  );
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export function validateSettingsData(raw: unknown): ValidationResult<Settings> {
  const issues = makeIssues();
  if (!isRecord(raw)) {
    add(issues, 'settings', 'must be an object');
    return finish(issues, null);
  }
  const musicVolume = requireNumber(issues, raw, 'musicVolume', 'settings', { min: 0, max: 100 });
  const sfxVolume = requireNumber(issues, raw, 'sfxVolume', 'settings', { min: 0, max: 100 });
  const muted = requireBool(issues, raw, 'muted', 'settings');
  const reducedMotion = requireBool(issues, raw, 'reducedMotion', 'settings');
  const damageNumbers = requireBool(issues, raw, 'damageNumbers', 'settings');
  const screenShake = requireBool(issues, raw, 'screenShake', 'settings');
  if (issues.list.length > 0 || musicVolume === null || sfxVolume === null || muted === null || reducedMotion === null || damageNumbers === null || screenShake === null) {
    return finish(issues, null);
  }
  return finish(issues, {
    musicVolume: Math.round(musicVolume),
    sfxVolume: Math.round(sfxVolume),
    muted,
    reducedMotion,
    damageNumbers,
    screenShake,
  });
}

/** Used by the save-transfer UI to sanity-check constants without duplicating lists. */
export const VALIDATION_LIMITS = {
  maps: MAP_ORDER.length,
  towers: TOWER_ORDER.length,
  abilities: ABILITY_ORDER.length,
  enemies: Object.keys(ENEMIES).length,
  abilitiesDefined: Object.keys(ABILITIES).length,
} as const;
