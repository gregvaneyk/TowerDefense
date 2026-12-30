/**
 * Headless balance probe.
 *
 * A competent-but-not-optimal automated player holds each pass on each difficulty:
 * it builds at high-coverage cells, upgrades greedily, calls waves early, and uses
 * abilities on clusters and bosses. Run with `npm run balance`.
 */
import {
  ABILITIES,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  ENEMIES,
  MAPS,
  MAP_ORDER,
  TOWERS,
  TOWER_ORDER,
  getTowerLevelDef,
  getWaveDef,
} from '../src/game/data';
import {
  castAbility,
  createGame,
  drainEvents,
  getSellValue,
  placeTower,
  setTargeting,
  startNextWave,
  stepGame,
  upgradeTower,
} from '../src/game/engine';
import { samplePath } from '../src/game/maps';
import { SIMULATION_HZ, SIMULATION_STEP } from '../src/game/simulation';
import type { DifficultyId, GameState, MapDef, MasteryId, TowerType } from '../src/game/types';
const BUILD_CYCLE: TowerType[] = ['ranger', 'mortar', 'frost', 'storm', 'hex', 'ranger', 'ward', 'ranger', 'mortar', 'frost', 'storm', 'hex', 'ranger', 'ranger', 'ward'];
const MASTERY: Record<TowerType, MasteryId> = {
  ranger: 'a',
  mortar: 'a',
  frost: 'a',
  storm: 'a',
  hex: 'b',
  ward: 'a',
};

/**
 * Reference step used by `simulate()`: the shared 60 Hz game step by default. Only the
 * explicit `--hz=<n>` sensitivity mode changes it for the current process.
 */
let referenceStep = SIMULATION_STEP;
interface Spot {
  cx: number;
  cy: number;
  x: number;
  y: number;
  coverage: number;
}
function coverageSpots(map: MapDef): Spot[] {
  const samples: { x: number; y: number }[] = [];
  const step = Math.max(12, Math.round(map.pathLength / 220));
  for (let d = 0; d <= map.pathLength; d += step) samples.push(samplePath(map, d));
  const spots: Spot[] = [];
  for (let cy = 0; cy < map.rows; cy++) {
    for (let cx = 0; cx < map.cols; cx++) {
      if (map.terrain[cy][cx] !== '.') continue;
      const x = (cx + 0.5) * map.cell;
      const y = (cy + 0.5) * map.cell;
      let coverage = 0;
      for (const s of samples) {
        const d2 = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
        if (d2 <= 172 * 172) coverage += 1;
      }
      spots.push({ cx, cy, x, y, coverage });
    }
  }
  return spots.sort((a, b) => b.coverage - a.coverage || a.cy - b.cy || a.cx - b.cx);
}
function spend(state: GameState, spots: Spot[], map: MapDef, buildIndex: number): number {
  // Build until the watch is broad enough for the night, then pour gold into upgrades.
  const targetTowers = Math.min(14, 3 + Math.floor(state.wave * 0.62));
  let guard = 0;
  while (state.gold > 0 && guard++ < 40) {
    const nextType = BUILD_CYCLE[buildIndex % BUILD_CYCLE.length];
    const underStrength = state.towers.length < targetTowers;
    if (underStrength) {
      const spot = spots.find((s) => !state.towers.some((t) => t.cellX === s.cx && t.cellY === s.cy));
      if (!spot) break;
      const cost = TOWERS[nextType].levels[0].cost;
      if (state.gold < cost) break;
      const res = placeTower(state, nextType, spot.cx, spot.cy);
      if (!res.ok) break;
      buildIndex += 1;
      continue;
    }
    // Upgrade the cheapest available tier first so every tower pulls its weight.
    const options = state.towers
      .map((tower) => {
        if (tower.level >= 4) return null;
        const def = TOWERS[tower.type];
        const cost = tower.level === 3 ? def.masteries[MASTERY[tower.type]].cost : def.levels[tower.level === 1 ? 1 : 2].cost;
        return { tower, cost };
      })
      .filter((v): v is { tower: GameState['towers'][number]; cost: number } => v !== null)
      .sort((a, b) => a.cost - b.cost || a.tower.id - b.tower.id);
    const pick = options[0];
    if (!pick || state.gold < pick.cost) break;
    const res = upgradeTower(state, pick.tower.id, pick.tower.level === 3 ? MASTERY[pick.tower.type] : undefined);
    if (!res.ok) break;
  }
  return buildIndex;
}
function castAbilities(state: GameState): void {
  const alive = state.enemies.filter((e) => e.alive);
  if (alive.length === 0) return;
  const hasBoss = alive.some((e) => ENEMIES[e.type].isBoss);
  if ((state.abilities.rally ?? 99) <= 0 && (hasBoss || alive.length >= 9)) {
    castAbility(state, 'rally');
  }
  if (state.abilities.nova <= 0 && alive.length >= 3) {
    const target = clusterTarget(alive, ABILITIES.nova.radius ?? 135, hasBoss);
    if (target) castAbility(state, 'nova', target.x, target.y);
  }
  if (state.abilities.starfall <= 0 && (hasBoss || alive.length >= 5)) {
    const target = clusterTarget(alive, ABILITIES.starfall.radius ?? 105, hasBoss);
    if (target) castAbility(state, 'starfall', target.x, target.y);
  }
}
function clusterTarget(
  enemies: GameState['enemies'],
  radius: number,
  preferBoss: boolean,
): { x: number; y: number } | null {
  let best: { x: number; y: number; score: number } | null = null;
  for (const candidate of enemies) {
    let score = 0;
    for (const other of enemies) {
      if (Math.hypot(candidate.x - other.x, candidate.y - other.y) <= radius) score += 1;
    }
    if (preferBoss && ENEMIES[candidate.type].isBoss) score += 6;
    if (!best || score > best.score) best = { x: candidate.x, y: candidate.y, score };
  }
  return best ? { x: best.x, y: best.y } : null;
}
interface RunResult {
  mapId: string;
  difficulty: DifficultyId;
  outcome: string;
  wave: number;
  wavesCleared: number;
  lives: number;
  maxLives: number;
  gold: number;
  score: number;
  towers: number;
  masteries: number;
  timeSec: number;
  kills: number;
  leaks: string[];
  bossMin: Record<string, number>;
}
function simulate(mapId: MapDef['id'], difficulty: DifficultyId): RunResult {
  const state = createGame({ mapId, difficulty });
  const map = MAPS[mapId];
  const spots = coverageSpots(map);
  let buildIndex = 0;
  // Runs at the same fixed timestep as the browser game (60 Hz by default).
  const DT = referenceStep;
  let actionClock = 0;
  let started = false;
  const maxTime = 60 * 70;
  const leaks: string[] = [];
  const bossMin: Record<string, number> = {};
  while ((state.phase === 'prep' || state.phase === 'combat') && state.time < maxTime) {
    // On boss nights, focus the throne rather than the attendants.
    if (state.towers.length > 0 && state.wave <= 20) {
      const focusBoss = getWaveDef(state.wave).isBoss;
      for (const tower of state.towers) {
        const desired = focusBoss && tower.type !== 'ward' ? 'strong' : 'first';
        if (tower.targeting !== desired) setTargeting(state, tower.id, desired);
      }
    }
    if (state.phase === 'prep' && state.prepTimer > 0.15) {
      // Spend first, then call the wave for the maximum early-call bonus.
      buildIndex = spend(state, spots, map, buildIndex);
      if (!started || state.wave > 1 || state.towers.length > 0) {
        if (state.towers.length > 0) {
          startNextWave(state);
          started = true;
        }
      }
    }
    castAbilities(state);
    stepGame(state, DT);
    for (const enemy of state.enemies) {
      if (ENEMIES[enemy.type].isBoss) bossMin[enemy.type] = Math.min(bossMin[enemy.type] ?? 1, enemy.hp / enemy.maxHp);
    }
    for (const ev of drainEvents(state)) {
      if (ev.type === 'enemyLeaked') leaks.push('W' + state.wave + ':' + ev.enemyType + '(-' + ev.leak + ')');
    }
    actionClock += DT;
    if (actionClock >= 0.2) {
      actionClock = 0;
      buildIndex = spend(state, spots, map, buildIndex);
    }
  }
  return {
    mapId,
    difficulty,
    outcome: state.phase,
    wave: state.wave,
    wavesCleared: state.stats.wavesCleared,
    lives: state.lives,
    maxLives: state.maxLives,
    gold: state.gold,
    score: Math.round(state.stats.score),
    towers: state.towers.length,
    masteries: state.towers.filter((t) => t.level >= 4).length,
    timeSec: Math.round(state.time),
    kills: state.stats.enemiesKilled,
    leaks,
    bossMin,
  };
}
function main(): void {
  const onlyFast = process.argv.includes('--fast');
  const diffs = onlyFast ? DIFFICULTY_ORDER : DIFFICULTY_ORDER;
  const hzArg = process.argv.find((arg) => arg.startsWith('--hz='))?.split('=')[1];
  const hz = hzArg ? Number(hzArg) : SIMULATION_HZ;
  if (!Number.isFinite(hz) || hz <= 0 || hz > 240) {
    console.error('Invalid --hz value (expected 1..240).');
    process.exitCode = 1;
    return;
  }
  if (hz !== SIMULATION_HZ) {
    console.log(`Sensitivity mode: running reference bot at ${hz} Hz (game runs at ${SIMULATION_HZ} Hz).`);
  }
  referenceStep = 1 / hz;
  const mapArg = process.argv.find((arg) => arg.startsWith('--map='))?.split('=')[1];
  const maps = mapArg ? MAP_ORDER.filter((id) => id === mapArg) : MAP_ORDER;
  if (mapArg && maps.length === 0) {
    console.error("Unknown map: " + mapArg + ". Valid: " + MAP_ORDER.join(", "));
    process.exitCode = 1;
    return;
  }
  const results: RunResult[] = [];
  for (const mapId of maps) {
    for (const diff of diffs) {
      const res = simulate(mapId, diff);
      results.push(res);
      const icon = res.outcome === 'victory' ? 'WIN ' : 'LOSS';
      const leakNote = res.leaks.length ? ' leaks: ' + res.leaks.join(' ') : '';
      console.log(
        `${icon}  ${MAPS[mapId].name.padEnd(20)} ${DIFFICULTIES[diff].name.padEnd(10)}  wave ${String(res.wave).padStart(2)}/20  cleared ${String(res.wavesCleared).padStart(2)}  lives ${String(res.lives).padStart(2)}/${res.maxLives}  gold ${String(res.gold).padStart(5)}  score ${String(res.score).padStart(6)}  towers ${String(res.towers).padStart(2)} (${res.masteries} mastered)  ${Math.round(res.timeSec / 60)}m${String(res.timeSec % 60).padStart(2, '0')}s`,
      );
    }
  }
  console.log('\nSummary:');
  for (const mapId of maps) {
    const row = results.filter((r) => r.mapId === mapId);
    console.log(`  ${MAPS[mapId].name}: ${row.filter((r) => r.outcome === 'victory').length}/${row.length} victories`);
  }
  const losses = results.filter((r) => r.outcome !== 'victory');
  if (losses.length) {
    console.log('\nLosses to investigate:');
    for (const l of losses) console.log("  " + l.mapId + " / " + l.difficulty + ": stopped at wave " + l.wave + " (" + l.wavesCleared + " cleared)" + (l.leaks.length ? " | leaks: " + l.leaks.join(" ") : "") + " | bossMin: " + Object.entries(l.bossMin).map(([k,v]) => k + "=" + (v*100).toFixed(0) + "%").join(" "));
  }
  // Keep a couple of helpers referenced so the script documents the engine surface it relies on.
  void TOWER_ORDER;
  void getTowerLevelDef;
  void getSellValue;
  void TOWERS.ward.levels[0].cost;
}
main();
