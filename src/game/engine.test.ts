/**
 * Frostfall — engine verification suite.
 *
 * These tests are deterministic and use no clocks or randomness. They exercise the public
 * engine API only (plus plain-state setup such as placing enemies at known path distances,
 * which is how a save file or a deterministic test harness would stage a scenario).
 *
 * Geometry note: on Frostgate the road runs along row 8 from the left edge to column 13.
 * A tower on cell (3,7) sits at (168, 360), 48px above the road, and covers roughly
 * path-distance 45..338 with a 155px range. Most combat tests use that fixed stage so
 * expected numbers are easy to check by hand.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  canPlaceTower,
  castAbility,
  continueEndless,
  createGame,
  drainEvents,
  getSellValue,
  getTowerAt,
  getTowerAtCell,
  getTowerStats,
  placeTower,
  sellTower,
  setTargeting,
  startNextWave,
  stepGame,
  upgradeTower,
} from './engine';
import {
  ABILITIES,
  BETWEEN_PREP_TIME,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  ENEMIES,
  MAPS,
  MAP_ORDER,
  START_PREP_TIME,
  TOWERS,
  TOWER_ORDER,
  getTowerLevelDef,
  getWaveClearBonus,
  getWaveDef,
  getWaveHpMult,
} from './data';
import { cellCenter, positionOnPath } from './maps';
import type {
  AbilityId,
  DifficultyId,
  Enemy,
  EnemyType,
  GameEvent,
  GameState,
  MapId,
  MasteryId,
  Phase,
  TargetingMode,
  Tower,
  TowerType,
} from './types';

// ---------------------------------------------------------------------------
// Constants & tiny harness
// ---------------------------------------------------------------------------

const DT = 1 / 60;
/** Exact rational-ish step for loops where event timing matters. */
const EPS = 1e-9;
/** Stands in for "the dead don't get skipped" - paths and timings rely on it. */
const PLACEHOLDER_SPAWN = { type: 'thrall' as EnemyType, at: 1e9, slot: 999 };

function newGame(
  mapId: MapId = 'frostgate',
  difficulty: DifficultyId = 'warden',
  endless = false,
): GameState {
  const state = createGame({ mapId, difficulty, endless });
  drainEvents(state);
  return state;
}

/** Advance in fixed steps, draining and returning all events in order. */
function step(state: GameState, seconds: number, dt = DT): GameEvent[] {
  const events: GameEvent[] = [];
  let remaining = seconds;
  let guard = 0;
  while (remaining > 1e-9 && guard++ < 1_000_000) {
    const d = Math.min(dt, remaining);
    stepGame(state, d);
    remaining -= d;
    events.push(...drainEvents(state));
  }
  return events;
}

/** Advance single steps until `cond` holds (checked before each step and after each step). */
function runUntil(
  state: GameState,
  cond: (s: GameState) => boolean,
  maxSeconds = 60,
  dt = DT,
): GameEvent[] {
  const events: GameEvent[] = [];
  let elapsed = 0;
  while (!cond(state) && elapsed < maxSeconds) {
    stepGame(state, dt);
    elapsed += dt;
    events.push(...drainEvents(state));
  }
  if (!cond(state)) throw new Error(`runUntil timed out after ${maxSeconds}s`);
  return events;
}

function ofType<T extends GameEvent['type']>(
  events: GameEvent[],
  type: T,
): Extract<GameEvent, { type: T }>[] {
  return events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
}

function last<T>(items: T[]): T {
  expect(items.length).toBeGreaterThan(0);
  return items[items.length - 1];
}

function towerById(state: GameState, id: number): Tower {
  const tower = state.towers.find((t) => t.id === id);
  if (!tower) throw new Error(`tower ${id} not found`);
  return tower;
}

function addGold(state: GameState, amount = 1_000_000): void {
  state.gold += amount;
}

/** Put a game in "combat with no scheduled wave" mode so a test can stage its own fight. */
function arena(state: GameState, wave?: number): GameState {
  if (wave !== undefined) state.wave = wave;
  state.phase = 'combat';
  state.waveTime = 0;
  state.prepTimer = 0;
  state.spawnQueue = [{ ...PLACEHOLDER_SPAWN }];
  drainEvents(state);
  return state;
}

// ---------------------------------------------------------------------------
// Cell / tower / enemy staging helpers
// ---------------------------------------------------------------------------

interface Cell {
  cx: number;
  cy: number;
  x: number;
  y: number;
}

function isFreeCell(state: GameState, cx: number, cy: number): boolean {
  const map = MAPS[state.mapId];
  return (
    cx >= 0 &&
    cy >= 0 &&
    cx < map.cols &&
    cy < map.rows &&
    map.terrain[cy][cx] === '.' &&
    getTowerAtCell(state, cx, cy) === null
  );
}

function freeCells(state: GameState): Cell[] {
  const map = MAPS[state.mapId];
  const out: Cell[] = [];
  for (let cy = 0; cy < map.rows; cy++) {
    for (let cx = 0; cx < map.cols; cx++) {
      if (isFreeCell(state, cx, cy)) {
        out.push({ cx, cy, x: (cx + 0.5) * map.cell, y: (cy + 0.5) * map.cell });
      }
    }
  }
  return out;
}

/** Free buildable cell closest to (x,y); ties resolve row-major. */
function nearestBuildCell(state: GameState, x: number, y: number): Cell {
  let best: Cell | null = null;
  let bestDist = Infinity;
  for (const cell of freeCells(state)) {
    const d = Math.hypot(cell.x - x, cell.y - y);
    if (d < bestDist - 1e-9) {
      best = cell;
      bestDist = d;
    }
  }
  if (!best) throw new Error(`no free build cell near (${x}, ${y})`);
  return best;
}

/** Place `type` on the buildable cell nearest the road point at `distance` (usually free). */
function placeNear(state: GameState, type: TowerType, distance: number, free = true): Tower {
  const p = positionOnPath(MAPS[state.mapId], distance, 0);
  const cell = nearestBuildCell(state, p.x, p.y);
  if (free) addGold(state);
  const res = placeTower(state, type, cell.cx, cell.cy);
  if (!res.ok) throw new Error(`placeNear(${type} @ ${distance}) failed: ${res.error}`);
  return towerById(state, res.towerId!);
}

/** Place `type` at a given free buildable cell (usually free). */
function placeAt(state: GameState, type: TowerType, cx: number, cy: number, free = true): Tower {
  if (!isFreeCell(state, cx, cy)) throw new Error(`cell (${cx},${cy}) is not free buildable ground`);
  if (free) addGold(state);
  const res = placeTower(state, type, cx, cy);
  if (!res.ok) throw new Error(`placeAt(${type} @ ${cx},${cy}) failed: ${res.error}`);
  return towerById(state, res.towerId!);
}

/** Raise a tower all the way to a mastery (rich tests only). */
function masteryTower(state: GameState, tower: Tower, mastery: MasteryId = 'a'): Tower {
  for (let i = 0; i < 2; i++) {
    const res = upgradeTower(state, tower.id);
    if (!res.ok) throw new Error(`upgrade step ${i + 1} failed: ${res.error}`);
  }
  const res = upgradeTower(state, tower.id, mastery);
  if (!res.ok) throw new Error(`mastery ${mastery} upgrade failed: ${res.error}`);
  drainEvents(state);
  return tower;
}

/**
 * Build a plain Enemy object and push it into state. Used to stage exact scenarios
 * (high-HP dummies, bosses at a chosen health fraction, pinned heal-aura positions).
 */
function addEnemy(
  state: GameState,
  type: EnemyType,
  x: number,
  y: number,
  opts: Partial<Enemy> = {},
): Enemy {
  const def = ENEMIES[type];
  const maxHp = opts.maxHp ?? def.hp;
  const enemy: Enemy = {
    id: state.nextEnemyId++,
    type,
    hp: opts.hp ?? maxHp,
    maxHp,
    distance: 0,
    x,
    y,
    angle: 0,
    laneOffset: 0,
    baseSpeed: 0,
    slowPct: 0,
    slowUntil: 0,
    stunUntil: 0,
    burnDps: 0,
    burnUntil: 0,
    poisonDps: 0,
    poisonUntil: 0,
    cursePct: 0,
    curseUntil: 0,
    wardShredPct: 0,
    wardShredUntil: 0,
    auraSlowPct: 0,
    enraged: false,
    summonsDone: 0,
    hitUntil: 0,
    alive: true,
    spawnedAt: state.time,
    ...opts,
  };
  state.enemies.push(enemy);
  return enemy;
}

/** Enemy standing still on the road at `distance`; high HP keeps it alive unless overridden. */
function addPathEnemy(
  state: GameState,
  type: EnemyType,
  distance: number,
  opts: Partial<Enemy> = {},
): Enemy {
  const map = MAPS[state.mapId];
  const laneOffset = opts.laneOffset ?? 0;
  const pos = positionOnPath(map, distance, laneOffset);
  return addEnemy(state, type, pos.x, pos.y, {
    distance,
    laneOffset,
    angle: pos.angle,
    ...opts,
  });
}

/** Enemy pinned at arbitrary (x,y): stun skips the path reposition but nothing else. */
function addPinnedEnemy(
  state: GameState,
  type: EnemyType,
  x: number,
  y: number,
  opts: Partial<Enemy> = {},
): Enemy {
  return addEnemy(state, type, x, y, { stunUntil: 1e9, ...opts });
}

/** Standard damage sponge on the road at `distance` (never dies during a short test). */
function addTarget(
  state: GameState,
  type: EnemyType,
  distance: number,
  opts: Partial<Enemy> = {},
): Enemy {
  return addPathEnemy(state, type, distance, { hp: 50_000, maxHp: 50_000, ...opts });
}

/** Boss with max HP scaled exactly like the engine scales wave spawns. */
function addBoss(
  state: GameState,
  type: EnemyType,
  distance: number,
  hpFrac = 1,
  opts: Partial<Enemy> = {},
): Enemy {
  const def = ENEMIES[type];
  const map = MAPS[state.mapId];
  const diff = DIFFICULTIES[state.difficulty];
  const maxHp = def.hp * getWaveHpMult(state.wave) * map.hpMult * diff.enemyHpMult;
  return addPathEnemy(state, type, distance, { maxHp, hp: maxHp * hpFrac, ...opts });
}

function enemyById(state: GameState, id: number): Enemy {
  const enemy = state.enemies.find((e) => e.id === id);
  if (!enemy) throw new Error(`enemy ${id} not found`);
  return enemy;
}

/** First road distance at least `minDistance` whose path point is `minGap` away from (x,y). */
function pathDistanceOutsideAura(
  state: GameState,
  x: number,
  y: number,
  minGap: number,
  minDistance = 0,
): number {
  const map = MAPS[state.mapId];
  for (let d = minDistance; d <= map.pathLength; d += 2) {
    const p = positionOnPath(map, d, 0);
    if (Math.hypot(p.x - x, p.y - y) > minGap) return d;
  }
  throw new Error('no path distance outside aura');
}

/** Build a fresh tower of `type` at its mastered tier on the standard (3,7) stage. */
function masteredAtDefaultCell(state: GameState, type: TowerType, mastery: MasteryId): Tower {
  const tower = placeNear(state, type, 192);
  return masteryTower(state, tower, mastery);
}

// ---------------------------------------------------------------------------
// 1. createGame
// ---------------------------------------------------------------------------

describe('createGame', () => {
  it('initialises every map × difficulty from data formulas', () => {
    for (const mapId of MAP_ORDER) {
      for (const difficulty of DIFFICULTY_ORDER) {
        const state = createGame({ mapId, difficulty });
        const map = MAPS[mapId];
        const diff = DIFFICULTIES[difficulty];
        expect(state.version).toBe(1);
        expect(state.mapId).toBe(mapId);
        expect(state.difficulty).toBe(difficulty);
        expect(state.phase).toBe('prep');
        expect(state.wave).toBe(1);
        expect(state.endless).toBe(false);
        expect(state.prepTimer).toBe(START_PREP_TIME);
        expect(state.prepDuration).toBe(START_PREP_TIME);
        expect(state.time).toBe(0);
        expect(state.waveTime).toBe(0);
        expect(state.gold).toBe(Math.round(map.gold * diff.goldMult));
        expect(state.lives).toBe(Math.max(1, Math.round(map.lives * diff.livesMult)));
        expect(state.maxLives).toBe(state.lives);
        expect(state.enemies).toEqual([]);
        expect(state.towers).toEqual([]);
        expect(state.pendingStrikes).toEqual([]);
        expect(state.spawnQueue).toEqual([]);
        expect(state.nextEnemyId).toBe(1);
        expect(state.nextTowerId).toBe(1);
        expect(state.nextStrikeId).toBe(1);
        expect(state.abilities).toEqual({ nova: 0, starfall: 0, rally: 0 });
        expect(state.rallyUntil).toBe(0);
        expect(state.startedAt).toBe(0);
        expect(state.endedAt).toBeNull();
        expect(state.events).toEqual([]);
        expect(state.stats).toEqual({
          enemiesKilled: 0,
          bossesSlain: 0,
          leaks: 0,
          livesLost: 0,
          goldEarned: 0,
          goldSpent: 0,
          damageDealt: 0,
          towersBuilt: 0,
          wavesCleared: 0,
          score: 0,
        });
      }
    }
  });

  it('matches the documented starting gold and lives on every combination', () => {
    const expected: Record<string, [number, number]> = {
      'frostgate:wanderer': [370, 25],
      'frostgate:warden': [330, 20],
      'frostgate:nightmare': [320, 15],
      'sundered:wanderer': [358, 25],
      'sundered:warden': [320, 20],
      'sundered:nightmare': [310, 15],
      'hollowcrown:wanderer': [347, 23],
      'hollowcrown:warden': [310, 18],
      'hollowcrown:nightmare': [301, 14],
      'drownedabbey:wanderer': [403, 25],
      'drownedabbey:warden': [360, 20],
      'drownedabbey:nightmare': [349, 15],
      'cinderforge:wanderer': [448, 33],
      'cinderforge:warden': [400, 26],
      'cinderforge:nightmare': [388, 20],
      'rivensky:wanderer': [482, 40],
      'rivensky:warden': [430, 32],
      'rivensky:nightmare': [417, 24],
    };
    for (const mapId of MAP_ORDER) {
      for (const difficulty of DIFFICULTY_ORDER) {
        const state = createGame({ mapId, difficulty });
        expect([state.gold, state.lives]).toEqual(expected[`${mapId}:${difficulty}`]);
      }
    }
  });

  it('starts directly in endless at wave 21 when requested', () => {
    const state = createGame({ mapId: 'sundered', difficulty: 'warden', endless: true });
    expect(state.wave).toBe(21);
    expect(state.endless).toBe(true);
    expect(state.phase).toBe('prep');
    expect(state.enemies).toEqual([]);
    expect(state.prepTimer).toBe(START_PREP_TIME);
  });

  it('throws for an unknown map or difficulty', () => {
    expect(() => createGame({ mapId: 'nowhere' as MapId, difficulty: 'warden' })).toThrow();
    expect(() => createGame({ mapId: 'frostgate', difficulty: 'easy' as DifficultyId })).toThrow();
  });
});

// ---------------------------------------------------------------------------
// 2. Placement validation and placement
// ---------------------------------------------------------------------------

describe('tower placement', () => {
  it('rejects path, obstacle and out-of-bounds cells with specific reasons', () => {
    const state = newGame();
    expect(canPlaceTower(state, 'ranger', 0, 8)).toEqual({ ok: false, reason: 'Cannot build on the road' });
    expect(canPlaceTower(state, 'ranger', 6, 3)).toEqual({ ok: false, reason: 'Cannot build on the road' });
    expect(canPlaceTower(state, 'ranger', 0, 0)).toEqual({
      ok: false,
      reason: 'Cannot build on that terrain',
    });
    expect(canPlaceTower(state, 'ranger', 9, 6)).toEqual({
      ok: false,
      reason: 'Cannot build on that terrain',
    });
    expect(canPlaceTower(state, 'ranger', 0, 15)).toEqual({
      ok: false,
      reason: 'Cannot build on that terrain',
    });
    expect(canPlaceTower(state, 'ranger', -1, 0)).toEqual({ ok: false, reason: 'Outside the map' });
    expect(canPlaceTower(state, 'ranger', 32, 0)).toEqual({ ok: false, reason: 'Outside the map' });
    expect(canPlaceTower(state, 'ranger', 0, 18)).toEqual({ ok: false, reason: 'Outside the map' });
    expect(canPlaceTower(state, 'ranger', 3, 7.5)).toEqual({ ok: false, reason: 'Outside the map' });
    expect(canPlaceTower(state, 'ranger', Number.NaN, 7)).toEqual({
      ok: false,
      reason: 'Outside the map',
    });
  });

  it('rejects an occupied cell and unaffordable towers', () => {
    const state = newGame(); // 330 gold, warden
    addGold(state, 0);
    expect(placeTower(state, 'ranger', 3, 7).ok).toBe(true);
    drainEvents(state);
    expect(canPlaceTower(state, 'ranger', 3, 7)).toEqual({
      ok: false,
      reason: 'That ground is already taken',
    });
    // 330 - 70 = 260; a mortar costs 95, a second ranger is affordable but ranger is 70.
    const poor = newGame();
    poor.gold = 69;
    expect(canPlaceTower(poor, 'ranger', 3, 7)).toEqual({
      ok: false,
      reason: 'Not enough gold',
    });
    poor.gold = 70;
    expect(canPlaceTower(poor, 'ranger', 3, 7)).toEqual({ ok: true });
  });

  it('canPlaceTower is a pure query: no state mutation and no events', () => {
    const state = newGame();
    const before = JSON.stringify(state);
    expect(canPlaceTower(state, 'ranger', 3, 7)).toEqual({ ok: true });
    expect(canPlaceTower(state, 'ward', 4, 7)).toEqual({ ok: true });
    expect(canPlaceTower(state, 'ranger', 0, 8).ok).toBe(false);
    expect(JSON.stringify(state)).toBe(before);
    expect(state.events).toEqual([]);
    expect(state.towers).toEqual([]);
  });

  it('places a level-1 tower, deducts its cost, and emits towerPlaced', () => {
    const state = newGame(); // frostgate warden: 330 gold
    const res = placeTower(state, 'ranger', 3, 7);
    expect(res).toEqual({ ok: true, towerId: 1 });
    expect(state.gold).toBe(260);
    expect(state.stats.goldSpent).toBe(70);
    expect(state.stats.goldEarned).toBe(0);
    expect(state.stats.towersBuilt).toBe(1);
    expect(state.nextTowerId).toBe(2);
    const tower = state.towers[0];
    expect(tower).toEqual({
      id: 1,
      type: 'ranger',
      level: 1,
      mastery: null,
      x: 168,
      y: 360,
      cellX: 3,
      cellY: 7,
      targeting: 'first',
      cooldown: 0,
      angle: 0,
      totalSpent: 70,
      damageDone: 0,
      kills: 0,
      shots: 0,
      attackCounter: 0,
      lastShotAt: -1,
      builtAt: 0,
    });
    expect(state.events).toEqual([
      { type: 'towerPlaced', towerId: 1, towerType: 'ranger', x: 168, y: 360 },
    ]);
    expect(getTowerAtCell(state, 3, 7)).toBe(tower);
  });

  it('charges exactly the level-1 cost for each family', () => {
    const cells: [number, number][] = [
      [3, 7],
      [4, 7],
      [5, 7],
      [3, 9],
      [4, 9],
      [5, 9],
    ];
    const state = newGame();
    addGold(state, 10_000);
    let gold = state.gold;
    TOWER_ORDER.forEach((type, i) => {
      const before = gold;
      const res = placeTower(state, type, cells[i][0], cells[i][1]);
      expect(res.ok).toBe(true);
      expect(state.gold).toBe(before - TOWERS[type].levels[0].cost);
      gold = state.gold;
    });
    expect(state.stats.towersBuilt).toBe(6);
    expect(state.stats.goldSpent).toBe(TOWER_ORDER.reduce((sum, t) => sum + TOWERS[t].levels[0].cost, 0));
  });

  it('fails placeTower with an error event and leaves state untouched', () => {
    const state = newGame();
    const before = JSON.stringify(state);
    const res = placeTower(state, 'ranger', 0, 8);
    expect(res.ok).toBe(false);
    expect(res.error).toBe('Cannot build on the road');
    expect(state.gold).toBe(330);
    expect(state.towers).toEqual([]);
    expect(state.stats.goldSpent).toBe(0);
    expect(state.events).toHaveLength(1);
    expect(state.events[0]).toMatchObject({ type: 'error' });
    drainEvents(state);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('allows building and upgrading during combat, and rejects it once the run is over', () => {
    for (const phase of ['victory', 'defeat'] as Phase[]) {
      const state = newGame();
      addGold(state);
      placeTower(state, 'ranger', 3, 7);
      drainEvents(state);
      state.phase = phase;
      expect(canPlaceTower(state, 'mortar', 4, 7)).toEqual({ ok: false, reason: 'The battle is over' });
      expect(placeTower(state, 'mortar', 4, 7)).toMatchObject({ ok: false, error: 'The battle is over' });
      expect(upgradeTower(state, 1)).toMatchObject({ ok: false, error: 'The battle is over' });
      expect(sellTower(state, 1)).toMatchObject({ ok: false, error: 'The battle is over' });
      expect(setTargeting(state, 1, 'last')).toMatchObject({ ok: false, error: 'The battle is over' });
    }
    const state = newGame();
    addGold(state);
    arena(state);
    const placed = placeTower(state, 'ranger', 3, 7);
    expect(placed.ok).toBe(true);
    expect(upgradeTower(state, placed.towerId!)).toMatchObject({ ok: true });
    expect(towerById(state, placed.towerId!).level).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// 3. Queries, sell value, upgrades, targeting
// ---------------------------------------------------------------------------

describe('tower queries', () => {
  it('getTowerAtCell finds towers by cell and nothing on empty/path cells', () => {
    const state = newGame();
    const a = placeAt(state, 'ranger', 3, 7);
    const b = placeAt(state, 'frost', 4, 7);
    expect(getTowerAtCell(state, 3, 7)).toBe(a);
    expect(getTowerAtCell(state, 4, 7)).toBe(b);
    expect(getTowerAtCell(state, 5, 7)).toBeNull();
    expect(getTowerAtCell(state, 0, 8)).toBeNull();
    expect(getTowerAtCell(state, 99, 99)).toBeNull();
  });

  it('getTowerAt uses a ~28px world-space radius and picks the nearest tower', () => {
    const state = newGame();
    const a = placeAt(state, 'ranger', 3, 7); // (168, 360)
    const b = placeAt(state, 'frost', 4, 7); // (216, 360)
    expect(getTowerAt(state, 168, 360)).toBe(a);
    expect(getTowerAt(state, 168, 387.9)).toBe(a);
    expect(getTowerAt(state, 168, 388.1)).toBeNull();
    expect(getTowerAt(state, 167, 361)).toBe(a);
    // 200 is 16 from b and 32 from a → nearest is b.
    expect(getTowerAt(state, 200, 360)).toBe(b);
    // 184 is 16 from a and 32 from b.
    expect(getTowerAt(state, 184, 360)).toBe(a);
    // equidistant point (192, 360) → 24 from both → lower tower id (a).
    expect(getTowerAt(state, 192, 360)).toBe(a);
    expect(getTowerAt(state, 500, 500)).toBeNull();
  });

  it('drainEvents returns queued events and clears the queue', () => {
    const state = newGame();
    placeTower(state, 'ranger', 3, 7);
    const first = drainEvents(state);
    expect(first).toHaveLength(1);
    expect(first[0].type).toBe('towerPlaced');
    expect(state.events).toEqual([]);
    expect(drainEvents(state)).toEqual([]);
  });

  it('getTowerStats reports every effective field and sensible defaults', () => {
    const state = newGame();
    const ranger = placeAt(state, 'ranger', 3, 7);
    const stats = getTowerStats(state, ranger);
    expect(stats.def).toBe(TOWERS.ranger.levels[0]);
    expect(stats.name).toBe("Ranger's Roost");
    expect(stats.damage).toBe(16);
    expect(stats.fireRate).toBe(1.35);
    expect(stats.range).toBe(155);
    expect(stats.school).toBe('physical');
    expect(stats.splashRadius).toBe(0);
    expect(stats.chillRadius).toBe(0);
    expect(stats.chainCount).toBe(0);
    expect(stats.chainFalloff).toBe(0);
    expect(stats.chainRange).toBe(0);
    expect(stats.bonusTargets).toBe(0);
    expect(stats.bonusTargetPct).toBe(0);
    expect(stats.critChance).toBe(0);
    expect(stats.critMult).toBe(2);
    expect(stats.slowPct).toBe(0);
    expect(stats.slowDuration).toBe(0);
    expect(stats.stunEvery).toBe(0);
    expect(stats.stunDuration).toBe(0);
    expect(stats.burnDps).toBe(0);
    expect(stats.burnDuration).toBe(0);
    expect(stats.poisonDps).toBe(0);
    expect(stats.poisonDuration).toBe(0);
    expect(stats.cursePct).toBe(0);
    expect(stats.curseDuration).toBe(0);
    expect(stats.bonusVsSlowedPct).toBe(0);
    expect(stats.bonusVsBossPct).toBe(0);
    expect(stats.wardShredPct).toBe(0);
    expect(stats.wardShredDuration).toBe(0);
    expect(stats.executePct).toBe(0);
    expect(stats.plagueRadius).toBe(0);
    expect(stats.aura).toBeNull();
    expect(stats.buffDamagePct).toBe(0);
    expect(stats.buffRangePct).toBe(0);
    expect(stats.buffRatePct).toBe(0);
    expect(stats.rallyActive).toBe(false);
  });
});

describe('selling towers', () => {
  it('refunds floor(totalSpent * 0.7) and emits towerSold without touching goldSpent/goldEarned', () => {
    const state = newGame();
    state.gold = 1000;
    const res = placeTower(state, 'ranger', 3, 7);
    const tower = towerById(state, res.towerId!);
    expect(getSellValue(tower)).toBe(49); // floor(70 * 0.7)
    drainEvents(state);

    state.gold = 500;
    const sale = sellTower(state, tower.id);
    expect(sale).toEqual({ ok: true, towerId: tower.id, refund: 49 });
    expect(state.gold).toBe(549);
    expect(state.towers).toEqual([]);
    expect(getTowerAtCell(state, 3, 7)).toBeNull();
    expect(state.stats.goldSpent).toBe(70);
    expect(state.stats.goldEarned).toBe(0);
    expect(state.events).toEqual([
      { type: 'towerSold', towerId: tower.id, towerType: 'ranger', x: 168, y: 360, refund: 49 },
    ]);
  });

  it('refunds 70% of everything spent across upgrades and masteries', () => {
    const cases: { type: TowerType; mastery: MasteryId; spent: number; refund: number }[] = [
      { type: 'ranger', mastery: 'a', spent: 70 + 95 + 145 + 255, refund: 395 }, // 565 * .7 = 395.5
      { type: 'ranger', mastery: 'b', spent: 70 + 95 + 145 + 245, refund: 388 }, // 555 * .7 = 388.5
      { type: 'mortar', mastery: 'a', spent: 95 + 125 + 180 + 285, refund: 479 }, // 685 * .7 = 479.5
      { type: 'ward', mastery: 'b', spent: 90 + 115 + 175 + 275, refund: 458 }, // 655 * .7 = 458.5
    ];
    for (const c of cases) {
      const state = newGame();
      state.gold = 5000;
      const tower = placeNear(state, c.type, 192, false);
      masteryTower(state, tower, c.mastery);
      expect(tower.level).toBe(4);
      expect(tower.mastery).toBe(c.mastery);
      expect(tower.totalSpent).toBe(c.spent);
      expect(getSellValue(tower)).toBe(c.refund);
      const goldBefore = state.gold;
      const sale = sellTower(state, tower.id);
      expect(sale).toEqual({ ok: true, towerId: tower.id, refund: c.refund });
      expect(state.gold).toBe(goldBefore + c.refund);
      expect(state.stats.goldSpent).toBe(c.spent);
      expect(state.stats.goldEarned).toBe(0);
      expect(state.towers).toEqual([]);
    }
  });

  it('rejects selling an unknown tower', () => {
    const state = newGame();
    expect(getSellValue({ totalSpent: 100 } as Tower)).toBe(70);
    expect(sellTower(state, 42)).toMatchObject({ ok: false, error: 'Tower not found' });
  });
});

describe('upgrading towers', () => {
  it('walks ranger 1→2→3→mastery (a), charging each tier and updating stats', () => {
    const state = newGame();
    state.gold = 1000;
    const placed = placeTower(state, 'ranger', 3, 7);
    const tower = towerById(state, placed.towerId!);
    drainEvents(state);

    expect(getTowerStats(state, tower).name).toBe("Ranger's Roost");

    const u1 = upgradeTower(state, tower.id);
    expect(u1).toEqual({ ok: true, towerId: tower.id });
    expect(tower.level).toBe(2);
    expect(tower.mastery).toBeNull();
    expect(state.gold).toBe(835);
    expect(tower.totalSpent).toBe(165);
    let stats = getTowerStats(state, tower);
    expect(stats.name).toBe("Sharpshooter's Perch");
    expect(stats.def).toBe(TOWERS.ranger.levels[1]);
    expect([stats.damage, stats.fireRate, stats.range]).toEqual([27, 1.5, 168]);
    expect([stats.critChance, stats.critMult]).toEqual([0.15, 2]);
    expect(state.events).toEqual([
      { type: 'towerUpgraded', towerId: tower.id, towerType: 'ranger', level: 2, mastery: null, x: 168, y: 360 },
    ]);
    drainEvents(state);

    const u2 = upgradeTower(state, tower.id);
    expect(u2.ok).toBe(true);
    expect(tower.level).toBe(3);
    expect(tower.mastery).toBeNull();
    expect(state.gold).toBe(690);
    expect(tower.totalSpent).toBe(310);
    stats = getTowerStats(state, tower);
    expect(stats.name).toBe('Eagle Watch');
    expect([stats.damage, stats.fireRate, stats.range]).toEqual([43, 1.7, 182]);
    expect([stats.critChance, stats.critMult]).toEqual([0.2, 2.2]);
    drainEvents(state);

    // Reaching level 4 requires picking a mastery; both options are valid.
    expect(upgradeTower(state, tower.id)).toMatchObject({ ok: false, error: 'Choose a mastery' });
    expect(upgradeTower(state, tower.id, 'c' as MasteryId)).toMatchObject({
      ok: false,
      error: 'Choose a mastery',
    });
    expect(tower.level).toBe(3);
    expect(state.gold).toBe(690);
    drainEvents(state);

    const u3 = upgradeTower(state, tower.id, 'b');
    expect(u3.ok).toBe(true);
    expect(tower.level).toBe(4);
    expect(tower.mastery).toBe('b');
    expect(state.gold).toBe(690 - 245);
    expect(tower.totalSpent).toBe(555);
    stats = getTowerStats(state, tower);
    expect(stats.name).toBe('Windrunner');
    expect(stats.def).toBe(TOWERS.ranger.masteries.b);
    expect([stats.damage, stats.fireRate, stats.range]).toEqual([44, 3, 178]);
    expect([stats.bonusTargets, stats.bonusTargetPct]).toEqual([2, 0.7]);
    expect([stats.critChance, stats.critMult]).toEqual([0.15, 2]);
    expect(state.events).toEqual([
      { type: 'towerUpgraded', towerId: tower.id, towerType: 'ranger', level: 4, mastery: 'b', x: 168, y: 360 },
    ]);
    drainEvents(state);

    expect(upgradeTower(state, tower.id, 'a')).toMatchObject({
      ok: false,
      error: 'Tower is already at its mastery',
    });
    expect(tower.level).toBe(4);
    expect(tower.mastery).toBe('b');
    expect(state.gold).toBe(445);
  });

  it('walks every family through all tiers and both masteries at the data costs', () => {
    const cells: [number, number][] = [
      [3, 7],
      [4, 7],
      [5, 7],
      [3, 9],
      [4, 9],
      [5, 9],
    ];
    for (const mastery of ['a', 'b'] as MasteryId[]) {
      TOWER_ORDER.forEach((type, i) => {
        const state = newGame();
        state.gold = 5000;
        const def = TOWERS[type];
        const placed = placeTower(state, type, cells[i][0], cells[i][1]);
        const tower = towerById(state, placed.towerId!);
        let spent = def.levels[0].cost;
        let gold = state.gold;
        for (const level of [2, 3] as const) {
          const cost = def.levels[level - 1].cost;
          const res = upgradeTower(state, tower.id);
          expect(res.ok).toBe(true);
          expect(tower.level).toBe(level);
          expect(tower.totalSpent).toBe(spent + cost);
          expect(state.gold).toBe(gold - cost);
          spent += cost;
          gold = state.gold;
          const stats = getTowerStats(state, tower);
          expect(stats.def).toBe(getTowerLevelDef(def, level, null));
          expect(stats.name).toBe(getTowerLevelDef(def, level, null).name);
          expect(stats.damage).toBe(getTowerLevelDef(def, level, null).damage);
        }
        // Mastery argument is required only here.
        expect(upgradeTower(state, tower.id)).toMatchObject({ ok: false, error: 'Choose a mastery' });
        const mCost = def.masteries[mastery].cost;
        const mres = upgradeTower(state, tower.id, mastery);
        expect(mres.ok).toBe(true);
        expect(tower.level).toBe(4);
        expect(tower.mastery).toBe(mastery);
        expect(tower.totalSpent).toBe(spent + mCost);
        expect(state.gold).toBe(gold - mCost);
        expect(state.stats.goldSpent).toBe(spent + mCost);
        const stats = getTowerStats(state, tower);
        expect(stats.def).toBe(def.masteries[mastery]);
        expect(stats.name).toBe(def.masteries[mastery].name);
        expect(stats.damage).toBe(def.masteries[mastery].damage);
      });
    }
  });

  it('ignores a mastery argument below level 3 and enforces gold/validity', () => {
    const state = newGame();
    addGold(state, 1000);
    const placed = placeTower(state, 'frost', 3, 7);
    const tower = towerById(state, placed.towerId!);
    drainEvents(state);
    expect(upgradeTower(state, tower.id, 'b')).toMatchObject({ ok: true });
    expect(tower.level).toBe(2);
    expect(tower.mastery).toBeNull();
    expect(upgradeTower(state, tower.id, 'a')).toMatchObject({ ok: true });
    expect(tower.level).toBe(3);
    expect(tower.mastery).toBeNull();

    drainEvents(state);
    // Not enough gold: no gold is taken, no level change, error event only.
    state.gold = 269;
    expect(upgradeTower(state, tower.id, 'a')).toMatchObject({ ok: false, error: 'Not enough gold' });
    expect(tower.level).toBe(3);
    expect(tower.mastery).toBeNull();
    expect(state.gold).toBe(269);
    expect(state.stats.goldSpent).toBe(80 + 110 + 170);
    expect(ofType(state.events, 'towerUpgraded')).toHaveLength(0);
    drainEvents(state);

    state.gold = 270;
    expect(upgradeTower(state, tower.id, 'a')).toMatchObject({ ok: true });
    expect(tower.level).toBe(4);
    expect(tower.mastery).toBe('a');
    expect(state.gold).toBe(0);

    expect(upgradeTower(state, 999)).toMatchObject({ ok: false, error: 'Tower not found' });
  });
});

describe('targeting modes', () => {
  interface Stage {
    state: GameState;
    tower: Tower;
    enemies: Record<string, Enemy>;
  }

  /**
   * Four stationary enemies on the road around the (3,7) ranger:
   *   far   @ d=300 (hp 700)   nearTower @ d=200 (hp 300)
   *   mid   @ d=120 (hp 900)   closes  @ d=70  (hp 500)
   * Distances to the tower: far 118.1, nearTower 48.7, mid 86.5, closes 131.1.
   */
  function stage(): Stage {
    const state = newGame();
    const tower = placeNear(state, 'ranger', 192);
    arena(state);
    const enemies: Record<string, Enemy> = {
      far: addTarget(state, 'thrall', 300, { hp: 700, maxHp: 700 }),
      nearTower: addTarget(state, 'thrall', 200, { hp: 300, maxHp: 300 }),
      mid: addTarget(state, 'thrall', 120, { hp: 900, maxHp: 900 }),
      closes: addTarget(state, 'thrall', 70, { hp: 500, maxHp: 500 }),
    };
    return { state, tower, enemies };
  }

  it('defaults to first and selects the enemy furthest along the road', () => {
    const { state, tower, enemies } = stage();
    expect(tower.targeting).toBe('first');
    const events = step(state, DT);
    const shot = last(ofType(events, 'towerShot'));
    expect(shot.targetIds).toEqual([enemies.far.id]);
    expect(enemyById(state, enemies.far.id).hp).toBe(700 - 16);
  });

  it('last selects the least-advanced enemy; strong the highest current hp', () => {
    const lastStage = stage();
    expect(setTargeting(lastStage.state, lastStage.tower.id, 'last')).toEqual({
      ok: true,
      towerId: lastStage.tower.id,
    });
    expect(lastStage.tower.targeting).toBe('last');
    let events = step(lastStage.state, DT);
    expect(last(ofType(events, 'towerShot')).targetIds).toEqual([lastStage.enemies.closes.id]);
    expect(enemyById(lastStage.state, lastStage.enemies.closes.id).hp).toBe(500 - 16);

    const strongStage = stage();
    expect(setTargeting(strongStage.state, strongStage.tower.id, 'strong').ok).toBe(true);
    events = step(strongStage.state, DT);
    expect(last(ofType(events, 'towerShot')).targetIds).toEqual([strongStage.enemies.mid.id]);
    expect(enemyById(strongStage.state, strongStage.enemies.mid.id).hp).toBe(900 - 16);
  });

  it('near selects the enemy closest to the tower in world space', () => {
    const { state, tower, enemies } = stage();
    expect(setTargeting(state, tower.id, 'near').ok).toBe(true);
    const events = step(state, DT);
    expect(last(ofType(events, 'towerShot')).targetIds).toEqual([enemies.nearTower.id]);
    expect(enemyById(state, enemies.nearTower.id).hp).toBe(300 - 16);
  });

  it('re-evaluates the target every shot, so a stronger/boss enemy can take over', () => {
    const state = newGame();
    const tower = placeNear(state, 'ranger', 192);
    setTargeting(state, tower.id, 'strong');
    arena(state);
    const weakFar = addTarget(state, 'thrall', 300, { hp: 100, maxHp: 100 });
    const strongClose = addTarget(state, 'thrall', 180, { hp: 400, maxHp: 400 });

    let events = step(state, DT);
    expect(last(ofType(events, 'towerShot')).targetIds).toEqual([strongClose.id]);
    // Raise the far enemy above the close one: next shot switches.
    weakFar.hp = 5000;
    strongClose.hp = 4000;
    drainEvents(state);
    events = runUntil(state, (s) => towerById(s, tower.id).shots >= 2);
    expect(last(ofType(events, 'towerShot')).targetIds).toEqual([weakFar.id]);
  });

  it('breaks exact ties deterministically toward the lower enemy id', () => {
    // 'near': d=160 and d=224 are both exactly sqrt(32²+48²) from (168,360).
    const nearState = newGame();
    const nearTower = placeNear(nearState, 'ranger', 192);
    setTargeting(nearState, nearTower.id, 'near');
    arena(nearState);
    const first = addTarget(nearState, 'thrall', 160);
    addTarget(nearState, 'thrall', 224);
    let events = step(nearState, DT);
    expect(last(ofType(events, 'towerShot')).targetIds).toEqual([first.id]);

    // 'first': two enemies at the same distance → lower id wins.
    const firstState = newGame();
    const firstTower = placeNear(firstState, 'ranger', 192);
    arena(firstState);
    const lower = addTarget(firstState, 'thrall', 200);
    addTarget(firstState, 'thrall', 200);
    events = step(firstState, DT);
    expect(last(ofType(events, 'towerShot')).targetIds).toEqual([lower.id]);

    // 'strong': equal hp at different distances → lower id wins.
    const strongState = newGame();
    const strongTower = placeNear(strongState, 'ranger', 192);
    setTargeting(strongState, strongTower.id, 'strong');
    arena(strongState);
    const lowerStrong = addTarget(strongState, 'thrall', 120, { hp: 300, maxHp: 300 });
    addTarget(strongState, 'thrall', 260, { hp: 300, maxHp: 300 });
    events = step(strongState, DT);
    expect(last(ofType(events, 'towerShot')).targetIds).toEqual([lowerStrong.id]);
  });

  it('rejects invalid modes and unknown towers without changing the current mode', () => {
    const state = newGame();
    const tower = placeNear(state, 'ranger', 192);
    expect(setTargeting(state, tower.id, 'bogus' as TargetingMode)).toMatchObject({
      ok: false,
      error: 'Invalid targeting mode',
    });
    expect(tower.targeting).toBe('first');
    expect(setTargeting(state, 12345, 'last')).toMatchObject({
      ok: false,
      error: 'Tower not found',
    });
    expect(setTargeting(state, tower.id, 'first')).toEqual({ ok: true, towerId: tower.id });
  });
});

// ---------------------------------------------------------------------------
// 4. Damage: armor, ward, shred, curse, true damage, execute, DoT
// ---------------------------------------------------------------------------

describe('damage mitigation and amplification', () => {
  it('physical damage is reduced by armor and ignores ward', () => {
    // Ranger L1: 16 physical. Golem: 40% armor. 16 * 0.6 = 9.6.
    const golemState = newGame();
    const ranger = placeNear(golemState, 'ranger', 192);
    arena(golemState);
    const golem = addTarget(golemState, 'golem', 200);
    drainEvents(golemState);
    let events = step(golemState, DT);
    let dmg = ofType(events, 'enemyDamaged');
    expect(dmg).toHaveLength(1);
    expect(dmg[0]).toMatchObject({ id: golem.id, amount: 10, school: 'physical', kind: 'hit', crit: false });
    expect(golem.hp).toBeCloseTo(50_000 - 9.6, 8);
    expect(ranger.damageDone).toBeCloseTo(9.6, 8);
    expect(golemState.stats.damageDealt).toBeCloseTo(9.6, 8);

    // A wraith's 35% ward does nothing against physical arrows: 16 damage.
    const wraithState = newGame();
    placeNear(wraithState, 'ranger', 192);
    arena(wraithState);
    const wraith = addTarget(wraithState, 'wraith', 200);
    drainEvents(wraithState);
    events = step(wraithState, DT);
    dmg = ofType(events, 'enemyDamaged');
    expect(dmg[0]).toMatchObject({ amount: 16, school: 'physical' });
    expect(wraith.hp).toBeCloseTo(50_000 - 16, 8);
  });

  it('magic damage is reduced by ward (0..1 clamp) and ignores armor', () => {
    // Frost L1: 13 magic. Wraith 35% ward → 8.45. Golem 40% armor is ignored → 13.
    const wraithState = newGame();
    placeNear(wraithState, 'frost', 192);
    arena(wraithState);
    const wraith = addTarget(wraithState, 'wraith', 200);
    drainEvents(wraithState);
    let events = step(wraithState, DT);
    expect(ofType(events, 'enemyDamaged')[0]).toMatchObject({ amount: 8, school: 'magic', kind: 'hit' });
    expect(wraith.hp).toBeCloseTo(50_000 - 13 * 0.65, 8);

    const golemState = newGame();
    placeNear(golemState, 'frost', 192);
    arena(golemState);
    const golem = addTarget(golemState, 'golem', 200);
    drainEvents(golemState);
    events = step(golemState, DT);
    expect(ofType(events, 'enemyDamaged')[0]).toMatchObject({ amount: 13, school: 'magic' });
    expect(golem.hp).toBeCloseTo(50_000 - 13, 8);
  });

  it('curse amplifies every school, including true damage and DoTs', () => {
    // Direct field staging: +25% curse active.
    const state = newGame();
    placeNear(state, 'ranger', 192);
    arena(state, 5); // wave 5 → starfall = 220 + 26*5 = 350
    const thrall = addTarget(state, 'thrall', 200, {
      hp: 50_000,
      maxHp: 50_000,
      cursePct: 0.25,
      curseUntil: 100,
    });
    drainEvents(state);
    const events = step(state, DT);
    // Ranger 16 physical * 1.25 = 20.
    expect(ofType(events, 'enemyDamaged')[0]).toMatchObject({ amount: 20, school: 'physical' });
    expect(thrall.hp).toBeCloseTo(50_000 - 20, 8);

    const cast = castAbility(state, 'starfall', thrall.x, thrall.y);
    expect(cast.ok).toBe(true);
    drainEvents(state);
    const after = step(state, 0.7);
    const dmg = ofType(after, 'enemyDamaged').filter((e) => e.kind === 'ability');
    expect(dmg).toHaveLength(1);
    expect(dmg[0]).toMatchObject({ amount: 438, school: 'true', kind: 'ability' }); // 350 * 1.25 = 437.5 → 438
    // Previous ranger hit was 20; starfall adds 437.5.
    expect(thrall.hp).toBeCloseTo(50_000 - 20 - 437.5, 8);

    // A curse that has expired is ignored.
    const expired = newGame();
    placeNear(expired, 'ranger', 192);
    arena(expired);
    const foe = addTarget(expired, 'thrall', 200, {
      hp: 50_000,
      maxHp: 50_000,
      cursePct: 0.5,
      curseUntil: 0.0001,
    });
    drainEvents(expired);
    step(expired, DT); // time is now past the 0.0001 expiry
    expect(foe.hp).toBeCloseTo(50_000 - 16, 8);
  });

  it('hex curse applies after the direct hit and then amplifies later hits from any tower', () => {
    const state = newGame();
    // Hexbinder first in tower order, Ranger second. Both cover path distance 200.
    const hex = placeAt(state, 'hex', 3, 7);
    const ranger = placeAt(state, 'ranger', 4, 7);
    arena(state);
    const thrall = addTarget(state, 'thrall', 200);
    drainEvents(state);

    let events = step(state, DT);
    const dmg = ofType(events, 'enemyDamaged');
    // Hex fires first: 8 magic, no curse yet. Ranger's 16 physical then sees +10% curse → 17.6.
    expect(dmg).toHaveLength(2);
    expect(dmg[0]).toMatchObject({ amount: 8, school: 'magic' });
    expect(dmg[1]).toMatchObject({ amount: 18, school: 'physical' });
    expect(thrall.hp).toBeCloseTo(50_000 - 8 - 17.6, 8);
    expect(thrall.cursePct).toBe(0.1);
    expect(thrall.curseUntil).toBeCloseTo(state.time + 3.5, 8);
    expect(thrall.poisonDps).toBe(8);
    expect(thrall.poisonUntil).toBeCloseTo(state.time + 3.5, 8);
    expect(hex.shots).toBe(1);
    expect(ranger.shots).toBe(1);

    // Step past the next hex shot (cooldown 1/0.9 ≈ 1.111s) — the hex hit is now 8 * 1.1 = 8.8.
    drainEvents(state);
    events = runUntil(state, (s) => towerById(s, hex.id).shots >= 2, 5);
    const hexDmg = ofType(events, 'enemyDamaged').filter((e) => e.amount === 9 || e.amount === 8);
    // The hex hit rounds 8.8 to 9 (the ranger adds its own physical events too).
    expect(hexDmg.some((e) => e.school === 'magic' && e.amount === 9 && e.kind === 'hit')).toBe(true);
  });

  it('true damage ignores armor, ward and ward shred', () => {
    const state = newGame();
    arena(state, 5);
    const golem = addTarget(state, 'golem', 200, { hp: 50_000, maxHp: 50_000 });
    const wraith = addTarget(state, 'wraith', 210, { hp: 50_000, maxHp: 50_000 });
    drainEvents(state);
    // Both are within 105px of (golem.x, golem.y): wraith is 10px away.
    expect(castAbility(state, 'starfall', golem.x, golem.y).ok).toBe(true);
    drainEvents(state);
    const events = step(state, 0.7);
    const dmg = ofType(events, 'enemyDamaged').filter((e) => e.kind === 'ability');
    expect(dmg).toHaveLength(2);
    expect(dmg.every((e) => e.amount === 350 && e.school === 'true')).toBe(true);
    expect(golem.hp).toBeCloseTo(50_000 - 350, 8);
    expect(wraith.hp).toBeCloseTo(50_000 - 350, 8);
  });

  it('stats.damageDealt and tower.damageDone count actual HP removed, not overkill', () => {
    const state = newGame();
    const ranger = placeNear(state, 'ranger', 192, false);
    arena(state);
    const thrall = addTarget(state, 'thrall', 200, { hp: 5, maxHp: 70 });
    drainEvents(state);
    const events = step(state, DT);
    const dmg = ofType(events, 'enemyDamaged');
    expect(dmg).toHaveLength(1);
    expect(dmg[0]).toMatchObject({ amount: 5, school: 'physical', kind: 'hit' });
    expect(ofType(events, 'enemyDied')).toHaveLength(1);
    expect(ofType(events, 'enemyDied')[0]).toMatchObject({
      id: thrall.id,
      enemyType: 'thrall',
      bounty: 6,
      isBoss: false,
    });
    expect(state.stats.damageDealt).toBe(5);
    expect(ranger.damageDone).toBe(5);
    expect(ranger.kills).toBe(1);
    expect(state.stats.enemiesKilled).toBe(1);
    // Bounty 6, kill score = 6*5 + wave 1*3 = 33.
    expect(state.gold).toBe(260 + 6);
    expect(state.stats.goldEarned).toBe(6);
    expect(state.stats.score).toBe(33);
    expect(state.enemies).toEqual([]);
    expect(thrall.alive).toBe(false);
  });

  it('every enemy death and leak is emitted exactly once', () => {
    const state = newGame();
    const tower = placeNear(state, 'ranger', 192);
    // Two enemies die to the same volley, two others are far out of range and leak.
    arena(state);
    state.lives = 10;
    state.spawnQueue = [{ ...PLACEHOLDER_SPAWN }];
    addTarget(state, 'thrall', 200, { hp: 1, maxHp: 1 });
    addTarget(state, 'thrall', 220, { hp: 1, maxHp: 1 });
    const map = MAPS[state.mapId];
    addPathEnemy(state, 'thrall', map.pathLength - 2, { baseSpeed: 200, hp: 500, maxHp: 500 });
    addPathEnemy(state, 'ghoul', map.pathLength - 2, { baseSpeed: 200, hp: 500, maxHp: 500 });
    drainEvents(state);
    const events = step(state, 1.7);
    expect(tower.shots).toBe(2);
    expect(ofType(events, 'enemyDied').map((e) => e.enemyType).sort()).toEqual(['thrall', 'thrall']);
    const leaked = ofType(events, 'enemyLeaked');
    expect(leaked).toHaveLength(2);
    expect(leaked.map((e) => e.enemyType).sort()).toEqual(['ghoul', 'thrall']);
    expect(leaked.every((e) => e.leak === 1)).toBe(true);
    expect(state.lives).toBe(8);
    expect(state.stats.leaks).toBe(2);
    expect(state.stats.livesLost).toBe(2);
    expect(state.stats.enemiesKilled).toBe(2);
    expect(state.phase).toBe('combat');
    expect(state.enemies).toEqual([]);
  });

  it('Soulreaper executes a non-boss enemy left at or below 12% health after its hit', () => {
    const state = newGame();
    const tower = placeNear(state, 'hex', 192);
    masteryTower(state, tower, 'b');
    arena(state);
    // 400 max HP; 45 HP before the hit. 38 magic → 7 HP = 1.75% ≤ 12% → execute for the remaining 7.
    const thrall = addTarget(state, 'thrall', 200, { hp: 45, maxHp: 400 });
    drainEvents(state);
    const events = step(state, DT);
    expect(ofType(events, 'enemyDied')).toHaveLength(1);
    expect(ofType(events, 'enemyDied')[0].id).toBe(thrall.id);
    const dmg = ofType(events, 'enemyDamaged');
    expect(dmg).toHaveLength(2);
    expect(dmg[0]).toMatchObject({ amount: 38, school: 'magic', kind: 'hit' });
    expect(dmg[1]).toMatchObject({ amount: 7, school: 'magic', kind: 'execute', crit: false });
    expect(state.stats.damageDealt).toBe(45);
    expect(tower.damageDone).toBe(45);
    expect(tower.kills).toBe(1);
    expect(thrall.hp).toBe(0);
    expect(thrall.alive).toBe(false);
  });

  it('does not execute enemies above the threshold and never executes bosses', () => {
    // Above threshold: 100 HP of 400 → after 38 damage 62/400 = 15.5% > 12%.
    const above = newGame();
    const towerA = placeNear(above, 'hex', 192);
    masteryTower(above, towerA, 'b');
    arena(above);
    const tough = addTarget(above, 'thrall', 200, { hp: 100, maxHp: 400 });
    drainEvents(above);
    let events = step(above, DT);
    expect(ofType(events, 'enemyDamaged').some((e) => e.kind === 'execute')).toBe(false);
    expect(ofType(events, 'enemyDied')).toHaveLength(0);
    expect(tough.hp).toBe(62);
    expect(tough.alive).toBe(true);
    expect(tough.cursePct).toBe(0.35);
    expect(tough.poisonDps).toBe(38);
    expect(tough.poisonUntil).toBeCloseTo(above.time + 4, 8);
    expect(tough.curseUntil).toBeCloseTo(above.time + 5, 8);
    expect(towerA.damageDone).toBe(38);

    // Boss at 5% health: 500/10000; 38 magic damage is reduced 15% by the Bone Tyrant's ward → 32.3 (467.7 left),
    const bossState = newGame();
    const towerB = placeNear(bossState, 'hex', 192);
    masteryTower(bossState, towerB, 'b');
    arena(bossState);
    const boss = addTarget(bossState, 'boneTyrant', 200, { hp: 500, maxHp: 10_000 });
    drainEvents(bossState);
    events = step(bossState, DT);
    expect(ofType(events, 'enemyDamaged').some((e) => e.kind === 'execute')).toBe(false);
    expect(ofType(events, 'enemyDied')).toHaveLength(0);
    expect(boss.alive).toBe(true);
    expect(boss.hp).toBeCloseTo(467.7, 5);
    expect(towerB.kills).toBe(0);
    // The hit crossed the 65% summon threshold → wraiths were called (adds do not change the fact
    // that the boss itself survived).
    expect(ofType(events, 'bossSummon')).toHaveLength(1);
  });

  it('DoTs ignore armor and ward, respect curse, and are applied continuously', () => {
    // Golem 40% armor + burn 10 dps for 1.2s → 12 damage (not 7.2). No tower involved.
    const burnState = newGame();
    arena(burnState);
    const golem = addTarget(burnState, 'golem', 200, {
      burnDps: 10,
      burnUntil: 1.2,
    });
    drainEvents(burnState);
    step(burnState, 1.3);
    expect(golem.hp).toBeCloseTo(50_000 - 12, 0);

    // Wraith 35% ward + 20 poison dps + 25% curse for 1s → 20 * 1.25 = 25 damage.
    const poisonState = newGame();
    arena(poisonState);
    const wraith = addTarget(poisonState, 'wraith', 200, {
      hp: 50_000,
      maxHp: 50_000,
      poisonDps: 20,
      poisonUntil: 1,
      cursePct: 0.25,
      curseUntil: 1,
    });
    drainEvents(poisonState);
    step(poisonState, 1.1);
    expect(wraith.hp).toBeCloseTo(50_000 - 25, 0);

    // Burn + poison stack additively on one target: (10 + 5) dps for 1s.
    const bothState = newGame();
    arena(bothState);
    const thrall = addTarget(bothState, 'thrall', 200, {
      burnDps: 10,
      burnUntil: 1,
      poisonDps: 5,
      poisonUntil: 1,
    });
    drainEvents(bothState);
    step(bothState, 1.1);
    expect(thrall.hp).toBeCloseTo(50_000 - 15, 0);

    // DoT events: at most ~4 per second per enemy (global 0.25s grid), with a matching amount.
    const eventState = newGame();
    arena(eventState);
    const target = addTarget(eventState, 'thrall', 200, { poisonDps: 10, poisonUntil: 3 });
    drainEvents(eventState);
    const times: number[] = [];
    const amounts: number[] = [];
    for (let i = 0; i < 200; i++) {
      stepGame(eventState, DT);
      for (const ev of drainEvents(eventState)) {
        if (ev.type === 'enemyDamaged' && ev.kind === 'dot') {
          times.push(eventState.time);
          amounts.push(ev.amount);
          expect(ev.id).toBe(target.id);
          expect(ev.school).toBe('true');
          expect(ev.crit).toBe(false);
        }
      }
    }
    // 3s of poison → boundaries at 0.25 .. 2.75 (11 events); never more than 4 per second.
    expect(times.length).toBeGreaterThanOrEqual(10);
    expect(times.length).toBeLessThanOrEqual(12);
    for (let i = 1; i < times.length; i++) {
      // DoT events are emitted on a quantised ~0.25s grid; 1/30s sub-steps can shift a boundary by one tick.
      expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(0.23);
    }
    expect(amounts.every((a) => a === 3)).toBe(true); // 10 dps * 0.25s = 2.5 → 3
    // Real HP loss is continuous: ~10 dps for 3s.
    expect(target.hp).toBeGreaterThan(50_000 - 30.2);
    expect(target.hp).toBeLessThan(50_000 - 29.8);
  });

  it('DoT and curse reapplication keeps the strongest value and refreshes duration', () => {
    // A weaker Hexbinder hit must not lower an existing stronger poison/curse, but does extend it.
    const state = newGame();
    placeNear(state, 'hex', 192); // L1: 8 poison dps, 10% curse, 3.5s
    arena(state);
    const target = addTarget(state, 'thrall', 200, {
      poisonDps: 100,
      poisonUntil: 0.5,
      cursePct: 0.5,
      curseUntil: 0.5,
    });
    drainEvents(state);
    step(state, DT);
    expect(target.poisonDps).toBe(100);
    expect(target.cursePct).toBe(0.5);
    expect(target.poisonUntil).toBeCloseTo(state.time + 3.5, 8);
    expect(target.curseUntil).toBeCloseTo(state.time + 3.5, 8);
    // The stronger 100 dps poison really is what ticks: 0.1s → 10 * 1.5 = 15 damage (plus the 8 hit).
    const afterHit = target.hp;
    step(state, 0.1);
    expect(afterHit - target.hp).toBeCloseTo(15, 6);
  });
});

// ---------------------------------------------------------------------------
// 5. Ranger family
// ---------------------------------------------------------------------------

describe('ranger family', () => {
  it('L2 crits for 2× and L1 never crits', () => {
    const state = newGame();
    const tower = placeNear(state, 'ranger', 192);
    addGold(state, 500);
    expect(upgradeTower(state, tower.id).ok).toBe(true);
    arena(state);
    const dummy = addTarget(state, 'thrall', 200, { hp: 1_000_000, maxHp: 1_000_000 });
    drainEvents(state);

    const events = runUntil(state, (s) => towerById(s, tower.id).shots >= 24, 30);
    const hits = ofType(events, 'enemyDamaged').filter((e) => e.kind === 'hit');
    expect(hits.length).toBeGreaterThanOrEqual(24);
    const amounts = hits.map((h) => h.amount);
    expect(new Set(amounts)).toEqual(new Set([27, 54])); // 27, or 27 * 2 on a crit
    for (const h of hits) {
      expect(h.amount).toBe(h.crit ? 54 : 27);
    }
    const crits = hits.filter((h) => h.crit);
    expect(crits.length).toBeGreaterThan(0);
    expect(crits.length).toBeLessThan(hits.length);
    expect(towerById(state, tower.id).shots).toBe(hits.length);
    expect(state.stats.damageDealt).toBeCloseTo(amounts.reduce((a, b) => a + b, 0), 8);
    expect(dummy.hp).toBeCloseTo(1_000_000 - amounts.reduce((a, b) => a + b, 0), 6);
  });

  it('Moonstalker (a): 40% crit for 2.8×, +25% vs bosses, and armor still applies', () => {
    const state = newGame();
    const tower = placeNear(state, 'ranger', 192);
    masteryTower(state, tower, 'a');
    const stats = getTowerStats(state, tower);
    expect(stats.name).toBe('Moonstalker');
    expect([stats.damage, stats.fireRate, stats.range]).toEqual([88, 1.9, 232]);
    expect([stats.critChance, stats.critMult, stats.bonusVsBossPct]).toEqual([0.4, 2.8, 0.25]);

    arena(state);
    // Bone Tyrant: 35% physical armor, isBoss=true (no regeneration to muddy the arithmetic).
    const boss = addTarget(state, 'boneTyrant', 200, { hp: 1e9, maxHp: 1e9 });
    drainEvents(state);
    const events = runUntil(state, (s) => towerById(s, tower.id).shots >= 30, 30);
    const hits = ofType(events, 'enemyDamaged').filter((e) => e.kind === 'hit');
    expect(hits.length).toBeGreaterThanOrEqual(30);
    // non-crit: 88 * 1.25 * 0.65 = 71.5 → 72; crit: 88 * 2.8 * 1.25 * 0.65 = 200.2 → 200.
    expect(new Set(hits.map((h) => h.amount))).toEqual(new Set([72, 200]));
    for (const h of hits) expect(h.amount).toBe(h.crit ? 200 : 72);
    const crits = hits.filter((h) => h.crit).length;
    expect(crits).toBeGreaterThan(0);
    expect(crits).toBeLessThan(hits.length);
    expect(boss.hp).toBeLessThan(1e9);
    // 30 hits: each non-crit is 71.5 actual, each crit is 200.2 actual.
    const expectedLoss = hits.reduce((sum, h) => sum + (h.crit ? 200.2 : 71.5), 0);
    expect(boss.hp).toBeCloseTo(1e9 - expectedLoss, 5);
  });

  it('Windrunner (b): volley hits up to 3 in-range enemies; extras deal 70% and can crit', () => {
    const state = newGame();
    const tower = placeNear(state, 'ranger', 192);
    masteryTower(state, tower, 'b');
    const stats = getTowerStats(state, tower);
    expect(stats.name).toBe('Windrunner');
    expect([stats.damage, stats.fireRate, stats.range]).toEqual([44, 3, 178]);
    expect([stats.bonusTargets, stats.bonusTargetPct]).toEqual([2, 0.7]);
    expect([stats.critChance, stats.critMult]).toEqual([0.15, 2]);

    arena(state);
    // 'first' picks d=300; extras are the next highest-distance in-range enemies (290, 280).
    const primary = addTarget(state, 'thrall', 300, { hp: 5000, maxHp: 5000 });
    const extraA = addTarget(state, 'thrall', 290, { hp: 5000, maxHp: 5000 });
    const extraB = addTarget(state, 'thrall', 280, { hp: 5000, maxHp: 5000 });
    const fourth = addTarget(state, 'thrall', 270, { hp: 5000, maxHp: 5000 });
    const outOfRange = addTarget(state, 'thrall', 500, { hp: 5000, maxHp: 5000 });
    drainEvents(state);

    const events = step(state, DT);
    const shot = last(ofType(events, 'towerShot'));
    expect(shot.targetIds).toEqual([primary.id, extraA.id, extraB.id]);
    expect(tower.shots).toBe(1);
    expect(tower.attackCounter).toBe(1);

    const drops = [primary, extraA, extraB].map((e) => 5000 - e.hp);
    expect([44, 88]).toContain(drops[0]);
    for (const extraDrop of drops.slice(1)) {
      expect(extraDrop).toBeGreaterThanOrEqual(30.8 - 1e-9);
      expect(extraDrop).toBeLessThanOrEqual(61.6 + 1e-9);
      // Extras roll crits independently of the primary arrow.
      expect([30.8, 61.6].some((v) => Math.abs(extraDrop - v) < 1e-6)).toBe(true);
    }
    expect(fourth.hp).toBe(5000); // only 2 extras
    expect(outOfRange.hp).toBe(5000);

    // The crit flag on towerShot tells whether any of the three arrows crit; individual
    // enemyDamaged events carry their own crit flag matching the actual multiplier.
    const dmg = ofType(events, 'enemyDamaged');
    expect(dmg).toHaveLength(3);
    expect(dmg[0].amount).toBe(drops[0] === 88 ? 88 : 44);
    expect(dmg[0].crit).toBe(drops[0] === 88);
    // 44 * 0.7 = 30.8 → 31; 30.8 * 2 = 61.6 → 62.
    expect(dmg[1].amount).toBe(dmg[1].crit ? 62 : 31);
    expect(dmg[2].amount).toBe(dmg[2].crit ? 62 : 31);
    expect(shot.crit).toBe(dmg.some((d) => d.crit));
  });

  it('Windrunner only adds as many extras as exist in range', () => {
    for (const count of [1, 2, 3]) {
      const state = newGame();
      const tower = placeNear(state, 'ranger', 192);
      masteryTower(state, tower, 'b');
      arena(state);
      const ids: number[] = [];
      for (let i = 0; i < count; i++) {
        ids.push(addTarget(state, 'thrall', 300 - i * 10, { hp: 5000, maxHp: 5000 }).id);
      }
      drainEvents(state);
      const events = step(state, DT);
      expect(last(ofType(events, 'towerShot')).targetIds).toEqual(ids);
    }
  });
});
