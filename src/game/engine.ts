/**
 * Frostfall — deterministic simulation engine.
 *
 * Pure TypeScript: no DOM, no clocks, no randomness, no module-level mutable state.
 * `GameState` is plain JSON-compatible data and survives `JSON.parse(JSON.stringify(state))`.
 * All gameplay timing is driven by `state.time` and the `dt` passed to `stepGame`.
 *
 * See docs/ENGINE_NOTES.md for implementation decisions and edge-case rules.
 */

import {
  ABILITIES,
  ABILITY_ORDER,
  BETWEEN_PREP_TIME,
  DIFFICULTIES,
  ENEMIES,
  RALLY_HASTE_PCT,
  START_PREP_TIME,
  TOWERS,
  getTowerLevelDef,
  getWaveClearBonus,
  getWaveDef,
  getWaveHpMult,
} from './data';
import { MAPS, cellCenter, positionOnPath } from './maps';
import type {
  AbilityId,
  AuraDef,
  CommandResult,
  DamageSchool,
  DifficultyDef,
  EffectiveTowerStats,
  Enemy,
  EnemyType,
  GameConfig,
  GameState,
  MapDef,
  MasteryId,
  PendingStrike,
  PlacementCheck,
  SpawnItem,
  TargetingMode,
  Tower,
  TowerLevelDef,
  TowerType,
} from './types';

// ---------------------------------------------------------------------------
// Tuning constants (engine-internal, not content balance)
// ---------------------------------------------------------------------------

/** Largest dt a single stepGame call may advance (the app drives 60fps; up to 0.1s). */
const MAX_STEP_SECONDS = 0.25;
/** Internal integration sub-step; keeps fast enemies / fast towers accurate under lag. */
const MAX_SUBSTEP_SECONDS = 1 / 30;
/** World-space radius for `getTowerAt` (pixels). */
const TOWER_HIT_RADIUS = 28;
/** Deterministic lane offsets in pixels (within the ±6–10px spec); indexed by spawn slot. */
const LANE_OFFSETS = [-8, 6, -7, 9, -6, 8, -9, 7];
/** Plaguebringer spreads to at most this many nearby enemies. */
const PLAGUE_MAX_TARGETS = 4;
/** Minimum duration (seconds) of the renderer hit-flash window after any damage. */
const HIT_FLASH_SECONDS = 0.12;
/** DoT damage-number events are emitted on a 4 Hz global grid per enemy. */
const DOT_EVENT_INTERVAL = 0.25;
/** Boss adds spawn 30–40px behind the boss, cycling through 30/35/40. */
const SUMMON_BACK_OFFSETS = [30, 35, 40];
const EPS = 1e-9;

// ---------------------------------------------------------------------------
// Small numeric helpers
// ---------------------------------------------------------------------------

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** Rounded, display-friendly damage amount. Non-zero damage never shows as 0. */
function eventAmount(actual: number): number {
  if (actual <= 0) return 0;
  const rounded = Math.round(actual);
  return rounded < 1 ? 1 : rounded;
}

/**
 * Deterministic 32-bit integer hash → [0, 1). Used for crit rolls so the simulation
 * never needs Math.random(). Crits are keyed by tower + attack + target, so each
 * target of a volley rolls independently and replays / save-loads identically.
 */
function hash01(a: number, b: number, c: number, d: number): number {
  let h =
    (Math.imul(a | 0, 0x9e3779b1) ^
      Math.imul(b | 0, 0x85ebca6b) ^
      Math.imul(c | 0, 0xc2b2ae35) ^
      Math.imul(d | 0, 0x27d4eb2f)) >>>
    0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

function critRoll(tower: Tower, enemy: Enemy): number {
  return hash01(tower.id, tower.attackCounter, enemy.id, tower.shots);
}

// ---------------------------------------------------------------------------
// State lookups
// ---------------------------------------------------------------------------

function mapOf(state: GameState): MapDef {
  return MAPS[state.mapId];
}

function diffOf(state: GameState): DifficultyDef {
  return DIFFICULTIES[state.difficulty];
}

function addScore(state: GameState, base: number): void {
  state.stats.score += Math.round(base * diffOf(state).scoreMult);
}

function failCommand(state: GameState, message: string): CommandResult {
  state.events.push({ type: 'error', message });
  return { ok: false, error: message };
}

// ---------------------------------------------------------------------------
// Status helpers
// ---------------------------------------------------------------------------

function activeSlowPct(state: GameState, e: Enemy): number {
  const direct = e.slowUntil > state.time ? e.slowPct : 0;
  return Math.max(direct, e.auraSlowPct);
}

/** Effective slow after slow resistance and the 80% cap. */
function effectiveSlowPct(state: GameState, e: Enemy): number {
  const def = ENEMIES[e.type];
  return Math.min(0.8, activeSlowPct(state, e) * (1 - clamp01(def.slowResist)));
}

function isSlowed(state: GameState, e: Enemy): boolean {
  return effectiveSlowPct(state, e) > 0;
}

function activeCursePct(state: GameState, e: Enemy): number {
  return e.curseUntil > state.time ? Math.max(0, e.cursePct) : 0;
}

function activeWardShredPct(state: GameState, e: Enemy): number {
  return e.wardShredUntil > state.time ? Math.max(0, e.wardShredPct) : 0;
}

/**
 * Apply a slow. Strongest slow wins; the duration is refreshed on every application.
 * A weaker slow extends the remaining duration of the stronger one but never weakens it.
 */
function applySlow(state: GameState, e: Enemy, pct: number, duration: number): void {
  if (!e.alive || pct <= 0 || duration <= 0) return;
  const now = state.time;
  const active = e.slowUntil > now;
  if (!active || pct >= e.slowPct) {
    e.slowPct = pct;
    e.slowUntil = now + duration;
  } else {
    e.slowUntil = Math.max(e.slowUntil, now + duration);
  }
}

/** Burn / poison: refreshed on reapplication — max dps, max duration, independently. */
function applyDot(e: Enemy, which: 'burn' | 'poison', dps: number, duration: number, now: number): void {
  if (dps <= 0 || duration <= 0) return;
  if (which === 'burn') {
    const active = e.burnUntil > now;
    e.burnDps = active ? Math.max(e.burnDps, dps) : dps;
    e.burnUntil = Math.max(active ? e.burnUntil : 0, now + duration);
  } else {
    const active = e.poisonUntil > now;
    e.poisonDps = active ? Math.max(e.poisonDps, dps) : dps;
    e.poisonUntil = Math.max(active ? e.poisonUntil : 0, now + duration);
  }
}

/** Curse: like DoTs — strongest curse percentage wins, duration refreshed independently. */
function applyCurse(e: Enemy, pct: number, duration: number, now: number): void {
  if (pct <= 0 || duration <= 0) return;
  const active = e.curseUntil > now;
  e.cursePct = active ? Math.max(e.cursePct, pct) : pct;
  e.curseUntil = Math.max(active ? e.curseUntil : 0, now + duration);
}

/** Ward shred: `max(current, new)` for both the shred and its expiry. */
function applyWardShred(e: Enemy, pct: number, duration: number, now: number): void {
  if (pct <= 0 || duration <= 0) return;
  const active = e.wardShredUntil > now;
  e.wardShredPct = Math.max(active ? e.wardShredPct : 0, pct);
  e.wardShredUntil = Math.max(active ? e.wardShredUntil : 0, now + duration);
}

/** Stun stops movement only; its duration is scaled by the target's ccResist. */
function applyStun(state: GameState, e: Enemy, duration: number): void {
  if (!e.alive || duration <= 0) return;
  const def = ENEMIES[e.type];
  const effective = duration * (1 - clamp01(def.ccResist));
  if (effective > 0) e.stunUntil = Math.max(e.stunUntil, state.time + effective);
}

// ---------------------------------------------------------------------------
// Enemy creation / lifecycle
// ---------------------------------------------------------------------------

/**
 * Spawn an enemy at a path distance and push it into the world. Used both for wave
 * spawns and boss summons; HP/speed always use the current wave scaling.
 */
function spawnEnemyAt(state: GameState, type: EnemyType, distance: number, laneOffset: number): Enemy {
  const map = mapOf(state);
  const diff = diffOf(state);
  const def = ENEMIES[type];
  const now = state.time;
  const hp = def.hp * getWaveHpMult(state.wave) * map.hpMult * diff.enemyHpMult;
  const baseSpeed = def.speed * map.speedMult * diff.enemySpeedMult;
  const d = Math.max(0, Math.min(distance, map.pathLength));
  const pos = positionOnPath(map, d, laneOffset);
  const enemy: Enemy = {
    id: state.nextEnemyId++,
    type,
    hp,
    maxHp: hp,
    distance: d,
    x: pos.x,
    y: pos.y,
    angle: pos.angle,
    laneOffset,
    baseSpeed,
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
    spawnedAt: now,
  };
  state.enemies.push(enemy);
  state.events.push({
    type: 'enemySpawn',
    id: enemy.id,
    enemyType: type,
    x: enemy.x,
    y: enemy.y,
    isBoss: def.isBoss,
  });
  return enemy;
}

function buildSpawnQueue(wave: number): SpawnItem[] {
  const def = getWaveDef(wave);
  const items: SpawnItem[] = [];
  let slot = 0;
  for (const group of def.groups) {
    for (let i = 0; i < group.count; i++) {
      items.push({
        type: group.type,
        at: Math.round((group.delay + i * group.interval) * 1000) / 1000,
        slot: slot++,
      });
    }
  }
  items.sort((a, b) => a.at - b.at || a.slot - b.slot);
  return items;
}

/**
 * Plaguebringer: when a poisoned enemy dies, its poison spreads to up to four living
 * non-boss enemies within the strongest plague radius. The spreading poison uses at
 * least the dead foe's current DPS and at least the Plaguebringer's full duration.
 */
function spreadPlague(state: GameState, dead: Enemy): void {
  const now = state.time;
  let bestRadius = 0;
  let bestDps = 0;
  let bestDuration = 0;
  for (const tower of state.towers) {
    if (tower.type !== 'hex') continue;
    const lvl = getTowerLevelDef(TOWERS.hex, tower.level, tower.mastery);
    const radius = lvl.plagueRadius ?? 0;
    if (radius <= 0) continue;
    if (radius > bestRadius) {
      bestRadius = radius;
      bestDps = lvl.poisonDps ?? 0;
      bestDuration = lvl.poisonDuration ?? 0;
    }
  }
  if (bestRadius <= 0) return;
  // Only the plague of a plague-capable tower spreads. Poison from other hex masteries
  // (Soulreaper etc.) must not gain a Plaguebringer's radius/duration just because a
  // Plaguebringer happens to be built somewhere: the dead foe's poison DPS has to match
  // the strongest plague DPS in play. (Poison DPS uniquely identifies its source; on
  // reapplication the strongest DPS always wins, so a Plaguebringer-poisoned foe keeps 54.)
  if (dead.poisonDps < bestDps - EPS) return;
  const r2 = bestRadius * bestRadius;
  const candidates = state.enemies.filter(
    (e) => e.alive && e.id !== dead.id && !ENEMIES[e.type].isBoss && dist2(e.x, e.y, dead.x, dead.y) <= r2 + EPS,
  );
  candidates.sort((a, b) => dist2(a.x, a.y, dead.x, dead.y) - dist2(b.x, b.y, dead.x, dead.y) || a.id - b.id);
  const dps = Math.max(dead.poisonDps, bestDps);
  const duration = Math.max(dead.poisonUntil - now, bestDuration);
  for (const target of candidates.slice(0, PLAGUE_MAX_TARGETS)) {
    applyDot(target, 'poison', dps, duration, now);
  }
}

/**
 * Boss thresholds: summons in descending hpPct order (once per threshold), then enrage.
 * Only called while the boss is still alive — a killing blow never triggers adds.
 */
function applyBossThresholds(state: GameState, e: Enemy): void {
  if (!e.alive) return;
  const def = ENEMIES[e.type];
  if (!def.isBoss) return;
  const frac = e.maxHp > 0 ? e.hp / e.maxHp : 0;

  if (def.summonAt && def.summonAt.length > 0) {
    const sorted = def.summonAt.slice().sort((a, b) => b.hpPct - a.hpPct);
    while (e.summonsDone < sorted.length && frac <= sorted[e.summonsDone].hpPct + EPS) {
      const summon = sorted[e.summonsDone];
      e.summonsDone += 1;
      state.events.push({
        type: 'bossSummon',
        bossId: e.id,
        enemyType: summon.enemy,
        count: summon.count,
        x: e.x,
        y: e.y,
      });
      for (let i = 0; i < summon.count; i++) {
        const back = SUMMON_BACK_OFFSETS[i % SUMMON_BACK_OFFSETS.length];
        const distance = Math.max(0, e.distance - back);
        spawnEnemyAt(state, summon.enemy, distance, 0);
      }
    }
  }

  if (def.enrageAt !== undefined && !e.enraged && frac <= def.enrageAt + EPS) {
    e.enraged = true;
    state.events.push({ type: 'bossEnrage', id: e.id, x: e.x, y: e.y });
  }
}

/** Kill an enemy exactly once: bounty, score, death event, plague spread. */
function killEnemy(state: GameState, e: Enemy, sourceTower?: Tower): void {
  if (!e.alive) return;
  e.alive = false;
  e.hp = 0;
  const def = ENEMIES[e.type];
  const now = state.time;
  const bounty = def.bounty;

  state.gold += bounty;
  state.stats.goldEarned += bounty;
  state.stats.enemiesKilled += 1;
  if (def.isBoss) state.stats.bossesSlain += 1;
  if (sourceTower) sourceTower.kills += 1;
  addScore(state, bounty * 5 + state.wave * 3 + (def.isBoss ? 500 : 0));

  state.events.push({
    type: 'enemyDied',
    id: e.id,
    enemyType: e.type,
    x: e.x,
    y: e.y,
    bounty,
    isBoss: def.isBoss,
  });

  if (e.poisonUntil > now && e.poisonDps > 0) spreadPlague(state, e);
}

// ---------------------------------------------------------------------------
// Damage application
// ---------------------------------------------------------------------------

interface DamageOptions {
  school: DamageSchool;
  kind: 'hit' | 'dot' | 'ability' | 'execute';
  crit?: boolean;
  sourceTower?: Tower;
}

/** Raw (already crit / bonus-adjusted) damage → mitigation → curse amplification. */
function mitigateDamage(state: GameState, e: Enemy, raw: number, school: DamageSchool): number {
  if (raw <= 0) return 0;
  const def = ENEMIES[e.type];
  let dmg = raw;
  if (school === 'physical') {
    dmg *= 1 - clamp01(def.armor);
  } else if (school === 'magic') {
    dmg *= 1 - clamp01(def.ward - activeWardShredPct(state, e));
  }
  dmg *= 1 + activeCursePct(state, e);
  return dmg > 0 ? dmg : 0;
}

/**
 * Apply already-mitigated HP loss. Emits `enemyDamaged`, credits stats, then handles
 * death or boss thresholds. Returns the actual HP removed (never overkill).
 */
function applyHpLoss(state: GameState, e: Enemy, dmg: number, opts: DamageOptions): number {
  if (!e.alive || dmg <= 0) return 0;
  const actual = Math.min(e.hp, dmg);
  if (actual <= 0) return 0;
  e.hp = Math.max(0, e.hp - dmg);
  e.hitUntil = state.time + HIT_FLASH_SECONDS;
  state.stats.damageDealt += actual;
  if (opts.sourceTower) opts.sourceTower.damageDone += actual;
  state.events.push({
    type: 'enemyDamaged',
    id: e.id,
    x: e.x,
    y: e.y,
    amount: eventAmount(actual),
    school: opts.school,
    crit: opts.crit === true,
    kind: opts.kind,
  });
  if (e.hp <= 0) {
    killEnemy(state, e, opts.sourceTower);
  } else {
    applyBossThresholds(state, e);
  }
  return actual;
}

function applyDamage(state: GameState, e: Enemy, raw: number, opts: DamageOptions): number {
  if (!e.alive || raw <= 0) return 0;
  const dmg = mitigateDamage(state, e, raw, opts.school);
  return applyHpLoss(state, e, dmg, opts);
}

/** Soulreaper execute: non-boss enemies at/below executePct after a direct hit are removed. */
function executeEnemy(state: GameState, e: Enemy, tower: Tower, school: DamageSchool): boolean {
  if (!e.alive) return false;
  const def = ENEMIES[e.type];
  if (def.isBoss) return false;
  const actual = e.hp;
  if (actual <= 0) return false;
  e.hp = 0;
  e.hitUntil = state.time + HIT_FLASH_SECONDS;
  state.stats.damageDealt += actual;
  tower.damageDone += actual;
  state.events.push({
    type: 'enemyDamaged',
    id: e.id,
    x: e.x,
    y: e.y,
    amount: eventAmount(actual),
    school,
    crit: false,
    kind: 'execute',
  });
  killEnemy(state, e, tower);
  return true;
}

/** Continuous DoT tick: ignores armor/ward, respects curse, can kill and trigger bosses. */
function applyDotDamage(state: GameState, e: Enemy, rawDps: number, dt: number): void {
  if (!e.alive || rawDps <= 0) return;
  const dmg = rawDps * dt * (1 + activeCursePct(state, e));
  if (dmg <= 0) return;
  const actual = Math.min(e.hp, dmg);
  e.hp = Math.max(0, e.hp - dmg);
  e.hitUntil = state.time + HIT_FLASH_SECONDS;
  state.stats.damageDealt += actual;
  if (e.hp <= 0) {
    killEnemy(state, e);
  } else {
    applyBossThresholds(state, e);
  }
}

// ---------------------------------------------------------------------------
// Enemy phase (statuses, DoT, regen, heal auras, slow auras, movement, leaks)
// ---------------------------------------------------------------------------

function movementSpeed(state: GameState, e: Enemy): number {
  const def = ENEMIES[e.type];
  let speed = e.baseSpeed * (1 - effectiveSlowPct(state, e));
  if (e.enraged && def.enrageSpeedPct) speed *= 1 + def.enrageSpeedPct;
  return speed;
}

interface SlowAura {
  x: number;
  y: number;
  radius: number;
  slowPct: number;
}

/** Enemy-slowing ward auras (Timeglass). Recomputed on demand; never stored in state. */
function getWardSlowAuras(state: GameState): SlowAura[] {
  const out: SlowAura[] = [];
  for (const ward of state.towers) {
    if (ward.type !== 'ward') continue;
    const lvl = getTowerLevelDef(TOWERS.ward, ward.level, ward.mastery);
    const aura = lvl.aura;
    if (aura && (aura.slowPct ?? 0) > 0) {
      out.push({ x: ward.x, y: ward.y, radius: aura.radius, slowPct: aura.slowPct ?? 0 });
    }
  }
  return out;
}

/**
 * Heal auras: every living healer heals living non-boss allies (never itself, never
 * bosses) within radius for the strongest applicable healPctPerSec. Capped at maxHp.
 */
function applyHealAuras(state: GameState, dt: number): void {
  const healers: { id: number; x: number; y: number; radius: number; pct: number }[] = [];
  for (const e of state.enemies) {
    if (!e.alive) continue;
    const aura = ENEMIES[e.type].healAura;
    if (aura) healers.push({ id: e.id, x: e.x, y: e.y, radius: aura.radius, pct: aura.healPctPerSec });
  }
  if (healers.length === 0) return;
  for (const recipient of state.enemies) {
    if (!recipient.alive || ENEMIES[recipient.type].isBoss || recipient.hp >= recipient.maxHp) continue;
    let best = 0;
    for (const healer of healers) {
      if (healer.id === recipient.id || healer.pct <= best) continue;
      if (dist2(recipient.x, recipient.y, healer.x, healer.y) <= healer.radius * healer.radius + EPS) best = healer.pct;
    }
    if (best > 0) {
      recipient.hp = Math.min(recipient.maxHp, recipient.hp + recipient.maxHp * best * dt);
    }
  }
}

/**
 * Advance all enemies by one sub-step. Returns true when the leak of this sub-step
 * reduced lives to 0 (defeat has been set; caller must stop processing the step).
 */
function updateEnemies(state: GameState, dt: number): boolean {
  const now = state.time;
  const map = mapOf(state);
  const snapshot = state.enemies.filter((e) => e.alive);
  const dotBoundary =
    Math.floor(now / DOT_EVENT_INTERVAL) !== Math.floor((now - dt) / DOT_EVENT_INTERVAL);

  // 1. Expire statuses, emit 4 Hz DoT damage numbers, apply continuous DoT, regenerate.
  for (const e of snapshot) {
    if (!e.alive) continue;
    if (e.slowUntil <= now) e.slowPct = 0;
    if (e.curseUntil <= now) e.cursePct = 0;
    if (e.wardShredUntil <= now) e.wardShredPct = 0;
    if (e.burnUntil <= now) e.burnDps = 0;
    if (e.poisonUntil <= now) e.poisonDps = 0;

    const burning = e.burnUntil > now && e.burnDps > 0;
    const poisoned = e.poisonUntil > now && e.poisonDps > 0;
    if (burning || poisoned) {
      const rawDps = (burning ? e.burnDps : 0) + (poisoned ? e.poisonDps : 0);
      if (dotBoundary) {
        // Damage-number approximation: current DoT rate × 0.25s × curse. Real HP loss is continuous.
        const shown = rawDps * DOT_EVENT_INTERVAL * (1 + activeCursePct(state, e));
        state.events.push({
          type: 'enemyDamaged',
          id: e.id,
          x: e.x,
          y: e.y,
          amount: eventAmount(shown),
          school: 'true',
          crit: false,
          kind: 'dot',
        });
      }
      applyDotDamage(state, e, rawDps, dt);
      if (!e.alive) continue;
    }

    const def = ENEMIES[e.type];
    if (def.regenPctPerSec && def.regenPctPerSec > 0 && e.hp < e.maxHp) {
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * def.regenPctPerSec * dt);
    }
  }

  // 2. Heal auras.
  applyHealAuras(state, dt);

  // 3. Timeglass-style enemy slow auras (recomputed every sub-step, never stacked).
  const slowAuras = getWardSlowAuras(state);
  if (slowAuras.length > 0) {
    for (const e of snapshot) {
      if (!e.alive) continue;
      let aura = 0;
      for (const a of slowAuras) {
        if (a.slowPct > aura && dist2(e.x, e.y, a.x, a.y) <= a.radius * a.radius + EPS) aura = a.slowPct;
      }
      e.auraSlowPct = aura;
    }
  } else {
    for (const e of snapshot) {
      if (e.alive) e.auraSlowPct = 0;
    }
  }

  // 4. Movement, stun gate, leaks.
  for (const e of snapshot) {
    if (!e.alive) continue;
    if (now < e.stunUntil) continue; // stun stops movement only
    e.distance += movementSpeed(state, e) * dt;
    if (e.distance >= map.pathLength) {
      const pos = positionOnPath(map, map.pathLength, e.laneOffset);
      e.distance = map.pathLength;
      e.x = pos.x;
      e.y = pos.y;
      e.angle = pos.angle;
      e.alive = false;
      const def = ENEMIES[e.type];
      const lost = Math.min(state.lives, def.leak);
      state.lives = Math.max(0, state.lives - lost);
      state.stats.leaks += 1;
      state.stats.livesLost += lost;
      state.events.push({
        type: 'enemyLeaked',
        id: e.id,
        enemyType: e.type,
        leak: lost,
        x: e.x,
        y: e.y,
      });
      if (state.lives <= 0) {
        state.phase = 'defeat';
        state.endedAt = now;
        state.events.push({ type: 'defeat', wave: state.wave });
        state.enemies = state.enemies.filter((en) => en.alive);
        return true;
      }
      continue;
    }
    const pos = positionOnPath(map, e.distance, e.laneOffset);
    e.x = pos.x;
    e.y = pos.y;
    e.angle = pos.angle;
  }
  return false;
}

function spawnDueEnemies(state: GameState): void {
  if (state.spawnQueue.length === 0) return;
  const due: SpawnItem[] = [];
  const rest: SpawnItem[] = [];
  for (const item of state.spawnQueue) {
    if (item.at <= state.waveTime + EPS) due.push(item);
    else rest.push(item);
  }
  if (due.length === 0) return;
  state.spawnQueue = rest;
  due.sort((a, b) => a.at - b.at || a.slot - b.slot);
  for (const item of due) {
    const def = ENEMIES[item.type];
    const lane = def.isBoss ? 0 : LANE_OFFSETS[item.slot % LANE_OFFSETS.length];
    spawnEnemyAt(state, item.type, 0, lane);
  }
}

// ---------------------------------------------------------------------------
// Tower queries & stats
// ---------------------------------------------------------------------------

/**
 * Effective stats for a tower at the current time: level/mastery definition plus the
 * single strongest covering ward aura and (if active) Rally haste. Ward towers report
 * their aura radius as range and never receive another ward's aura.
 */
export function getTowerStats(state: GameState, tower: Tower): EffectiveTowerStats {
  const def = TOWERS[tower.type];
  const lvl: TowerLevelDef = getTowerLevelDef(def, tower.level, tower.mastery);
  const isWard = tower.type === 'ward';
  const rallyActive = state.time < state.rallyUntil;
  const aura: AuraDef | null = lvl.aura ?? null;

  let buffDamagePct = 0;
  let buffRangePct = 0;
  let buffRatePct = 0;

  if (!isWard) {
    let best: AuraDef | null = null;
    for (const ward of state.towers) {
      if (ward.type !== 'ward') continue;
      const wardLvl = getTowerLevelDef(TOWERS.ward, ward.level, ward.mastery);
      const wardAura = wardLvl.aura;
      if (!wardAura) continue;
      if (dist2(tower.x, tower.y, ward.x, ward.y) > wardAura.radius * wardAura.radius + EPS) continue;
      if (
        best === null ||
        wardAura.damagePct > best.damagePct ||
        (wardAura.damagePct === best.damagePct && wardAura.radius > best.radius)
      ) {
        best = wardAura;
      }
    }
    if (best) {
      buffDamagePct = best.damagePct;
      buffRangePct = best.rangePct;
      buffRatePct = best.ratePct;
    }
  }

  const baseDamage = isWard ? 0 : lvl.damage;
  const baseRange = isWard ? aura?.radius ?? 0 : lvl.range;
  const baseRate = isWard ? 0 : lvl.fireRate;
  const damage = baseDamage * (1 + buffDamagePct);
  const range = isWard ? baseRange : baseRange * (1 + buffRangePct);
  const fireRate = baseRate * (1 + buffRatePct) * (rallyActive ? 1 + RALLY_HASTE_PCT : 1);

  return {
    def: lvl,
    name: lvl.name,
    damage,
    fireRate,
    range,
    school: lvl.school,
    splashRadius: lvl.splashRadius ?? 0,
    chillRadius: lvl.chillRadius ?? 0,
    chainCount: lvl.chainCount ?? 0,
    chainFalloff: lvl.chainFalloff ?? 0,
    chainRange: lvl.chainRange ?? 0,
    bonusTargets: lvl.bonusTargets ?? 0,
    bonusTargetPct: lvl.bonusTargetPct ?? 0,
    critChance: lvl.critChance ?? 0,
    critMult: lvl.critMult ?? 2,
    slowPct: lvl.slowPct ?? 0,
    slowDuration: lvl.slowDuration ?? 0,
    stunEvery: lvl.stunEvery ?? 0,
    stunDuration: lvl.stunDuration ?? 0,
    burnDps: lvl.burnDps ?? 0,
    burnDuration: lvl.burnDuration ?? 0,
    poisonDps: lvl.poisonDps ?? 0,
    poisonDuration: lvl.poisonDuration ?? 0,
    cursePct: lvl.cursePct ?? 0,
    curseDuration: lvl.curseDuration ?? 0,
    bonusVsSlowedPct: lvl.bonusVsSlowedPct ?? 0,
    bonusVsBossPct: lvl.bonusVsBossPct ?? 0,
    wardShredPct: lvl.wardShredPct ?? 0,
    wardShredDuration: lvl.wardShredDuration ?? 0,
    executePct: lvl.executePct ?? 0,
    plagueRadius: lvl.plagueRadius ?? 0,
    aura,
    buffDamagePct,
    buffRangePct,
    buffRatePct,
    rallyActive,
  };
}

function targetScore(state: GameState, tower: Tower, mode: TargetingMode, e: Enemy): number {
  switch (mode) {
    case 'first':
      return e.distance;
    case 'last':
      return -e.distance;
    case 'strong':
      return e.hp;
    case 'near':
      return -dist2(tower.x, tower.y, e.x, e.y);
  }
}

/**
 * Pick the best living enemy in range for the tower's targeting mode. Ties always
 * resolve to the lower enemy id, so the choice is deterministic. `exclude` is used by
 * Windrunner to select its remaining volley targets.
 */
function pickTarget(
  state: GameState,
  tower: Tower,
  range: number,
  exclude?: { has(id: number): boolean },
): Enemy | null {
  const r2 = range * range + EPS;
  const mode = tower.targeting;
  let best: Enemy | null = null;
  let bestScore = 0;
  for (const e of state.enemies) {
    if (!e.alive) continue;
    if (exclude && exclude.has(e.id)) continue;
    if (dist2(tower.x, tower.y, e.x, e.y) > r2) continue;
    const score = targetScore(state, tower, mode, e);
    if (
      best === null ||
      score > bestScore + 1e-9 ||
      (Math.abs(score - bestScore) <= 1e-9 && e.id < best.id)
    ) {
      best = e;
      bestScore = score;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Tower firing
// ---------------------------------------------------------------------------

interface ShotHit {
  enemy: Enemy;
  base: number;
}

/**
 * Fire one attack from `tower` at `primary`.
 *
 * Target sets are resolved at fire time, before any damage is dealt, so kills, boss
 * summons and new statuses cannot change who was hit by this attack.
 */
function fireTower(state: GameState, tower: Tower, stats: EffectiveTowerStats, primary: Enemy): void {
  const now = state.time;
  tower.attackCounter += 1;
  tower.shots += 1;
  tower.lastShotAt = now;
  tower.angle = Math.atan2(primary.y - tower.y, primary.x - tower.x);

  const impactX = primary.x;
  const impactY = primary.y;
  const hits: ShotHit[] = [];
  let chilled: Enemy[] | null = null;
  let burnTargets: Enemy[] | null = null;
  let shredTargets: Enemy[] | null = null;

  if (stats.chainCount > 0) {
    // Storm: primary, then nearest not-yet-hit enemy within chainRange of the previous
    // target; each jump multiplies the damage by chainFalloff.
    hits.push({ enemy: primary, base: stats.damage });
    const hitIds = new Set<number>([primary.id]);
    let previous: Enemy = primary;
    let factor = 1;
    for (let jump = 0; jump < stats.chainCount; jump++) {
      factor *= stats.chainFalloff;
      let next: Enemy | null = null;
      let nextDist = Infinity;
      for (const e of state.enemies) {
        if (!e.alive || hitIds.has(e.id)) continue;
        const d = dist2(e.x, e.y, previous.x, previous.y);
        if (d > stats.chainRange * stats.chainRange + EPS) continue;
        if (next === null || d < nextDist - 1e-9 || (Math.abs(d - nextDist) <= 1e-9 && e.id < next.id)) {
          next = e;
          nextDist = d;
        }
      }
      if (!next) break;
      hitIds.add(next.id);
      hits.push({ enemy: next, base: stats.damage * factor });
      previous = next;
    }
    if (stats.wardShredPct > 0) shredTargets = hits.map((h) => h.enemy);
  } else if (stats.splashRadius > 0) {
    // Mortar: full damage to every living enemy within splashRadius of the impact point
    // (the primary target's position at fire time). Primary is always included first.
    hits.push({ enemy: primary, base: stats.damage });
    const r2 = stats.splashRadius * stats.splashRadius + EPS;
    const others: Enemy[] = [];
    for (const e of state.enemies) {
      if (!e.alive || e.id === primary.id) continue;
      if (dist2(e.x, e.y, impactX, impactY) <= r2) others.push(e);
    }
    others.sort(
      (a, b) => dist2(a.x, a.y, impactX, impactY) - dist2(b.x, b.y, impactX, impactY) || a.id - b.id,
    );
    for (const e of others) hits.push({ enemy: e, base: stats.damage });
    if (stats.burnDps > 0) burnTargets = hits.map((h) => h.enemy);
  } else if (stats.chillRadius > 0) {
    // Frost: damage only the primary; slow every enemy within chillRadius of its position.
    hits.push({ enemy: primary, base: stats.damage });
    const r2 = stats.chillRadius * stats.chillRadius + EPS;
    const others: Enemy[] = [];
    for (const e of state.enemies) {
      if (!e.alive || e.id === primary.id) continue;
      if (dist2(e.x, e.y, impactX, impactY) <= r2) others.push(e);
    }
    others.sort(
      (a, b) => dist2(a.x, a.y, impactX, impactY) - dist2(b.x, b.y, impactX, impactY) || a.id - b.id,
    );
    chilled = [primary, ...others];
  } else if (stats.bonusTargets > 0) {
    // Windrunner: primary + up to bonusTargets other in-range enemies (by targeting
    // priority), each taking bonusTargetPct of the tower's damage.
    hits.push({ enemy: primary, base: stats.damage });
    const used = new Set<number>([primary.id]);
    for (let k = 0; k < stats.bonusTargets; k++) {
      const next = pickTarget(state, tower, stats.range, used);
      if (!next) break;
      used.add(next.id);
      hits.push({ enemy: next, base: stats.damage * stats.bonusTargetPct });
    }
  } else {
    hits.push({ enemy: primary, base: stats.damage });
  }

  // Per-target crit rolls and pre-mitigation bonuses. Slowed/boss bonuses are evaluated
  // against the target's state before this attack's own statuses are applied.
  const resolved = hits.map((hit) => {
    const crit = stats.critChance > 0 && critRoll(tower, hit.enemy) < stats.critChance;
    let raw = hit.base;
    if (crit) raw *= stats.critMult;
    if (stats.bonusVsSlowedPct > 0 && isSlowed(state, hit.enemy)) raw *= 1 + stats.bonusVsSlowedPct;
    if (stats.bonusVsBossPct > 0 && ENEMIES[hit.enemy.type].isBoss) raw *= 1 + stats.bonusVsBossPct;
    return { enemy: hit.enemy, raw, crit };
  });
  const anyCrit = resolved.some((r) => r.crit);

  state.events.push({
    type: 'towerShot',
    towerId: tower.id,
    towerType: tower.type,
    mastery: tower.mastery,
    x: tower.x,
    y: tower.y,
    targetIds: hits.map((h) => h.enemy.id),
    targetX: impactX,
    targetY: impactY,
    school: stats.school,
    splashRadius: stats.splashRadius,
    crit: anyCrit,
  });

  // 1. Direct damage (in target order; dead targets stop participating naturally).
  for (const r of resolved) {
    applyDamage(state, r.enemy, r.raw, {
      school: stats.school,
      kind: 'hit',
      crit: r.crit,
      sourceTower: tower,
    });
  }

  // 2. On-hit statuses (only for targets still alive).
  if (burnTargets && stats.burnDps > 0) {
    for (const e of burnTargets) if (e.alive) applyDot(e, 'burn', stats.burnDps, stats.burnDuration, now);
  }
  if (chilled && stats.slowPct > 0) {
    for (const e of chilled) if (e.alive) applySlow(state, e, stats.slowPct, stats.slowDuration);
  }
  if (shredTargets && stats.wardShredPct > 0) {
    for (const e of shredTargets) if (e.alive) applyWardShred(e, stats.wardShredPct, stats.wardShredDuration, now);
  }
  if (tower.type === 'hex' && primary.alive) {
    if (stats.poisonDps > 0) applyDot(primary, 'poison', stats.poisonDps, stats.poisonDuration, now);
    if (stats.cursePct > 0) applyCurse(primary, stats.cursePct, stats.curseDuration, now);
  }

  // 3. Execute (after the direct hit + hex statuses so a dying poisoned foe can spread plague).
  if (
    stats.executePct > 0 &&
    primary.alive &&
    !ENEMIES[primary.type].isBoss &&
    primary.hp / primary.maxHp <= stats.executePct + EPS
  ) {
    executeEnemy(state, primary, tower, stats.school);
  }

  // 4. Every-Nth-attack stuns apply to the primary target only.
  if (
    stats.stunEvery > 0 &&
    stats.stunDuration > 0 &&
    tower.attackCounter % stats.stunEvery === 0 &&
    primary.alive
  ) {
    applyStun(state, primary, stats.stunDuration);
  }
}

function updateTowers(state: GameState, dt: number): void {
  for (const tower of state.towers) {
    if (tower.type === 'ward') continue;
    if (tower.cooldown > 0) {
      tower.cooldown = Math.max(0, tower.cooldown - dt);
      if (tower.cooldown > 0) continue;
    }
    const stats = getTowerStats(state, tower);
    if (stats.fireRate <= 0) continue;
    const target = pickTarget(state, tower, stats.range);
    if (!target) continue;
    tower.cooldown = 1 / stats.fireRate;
    fireTower(state, tower, stats, target);
    if (state.phase !== 'combat') return;
  }
}

// ---------------------------------------------------------------------------
// Pending strikes & abilities
// ---------------------------------------------------------------------------

/** Resolve Starfall-style strikes whose `at` time has arrived (works in prep and combat). */
function resolvePendingStrikes(state: GameState): void {
  if (state.pendingStrikes.length === 0) return;
  const due = state.pendingStrikes.filter((s) => s.at <= state.time + EPS);
  if (due.length === 0) return;
  state.pendingStrikes = state.pendingStrikes.filter((s) => s.at > state.time + EPS);
  due.sort((a, b) => a.at - b.at || a.id - b.id);
  for (const strike of due) {
    state.events.push({
      type: 'abilityImpact',
      abilityId: strike.abilityId,
      x: strike.x,
      y: strike.y,
      radius: strike.radius,
    });
    const r2 = strike.radius * strike.radius + EPS;
    // Targets are fixed at resolution time, before any damage / death / summons.
    const targets = state.enemies.filter((e) => e.alive && dist2(e.x, e.y, strike.x, strike.y) <= r2);
    const school: DamageSchool = strike.abilityId === 'starfall' ? 'true' : 'magic';
    for (const e of targets) {
      applyDamage(state, e, strike.damage, { school, kind: 'ability' });
    }
    if (strike.slowPct > 0 && strike.slowDuration > 0) {
      for (const e of targets) if (e.alive) applySlow(state, e, strike.slowPct, strike.slowDuration);
    }
  }
}

/**
 * Cast an active ability.
 * - `nova`: immediate magic damage + 50% slow in radius at (x, y).
 * - `starfall`: schedules a delayed true-damage strike (resolved in stepGame).
 * - `rally`: +40% attack speed for all towers for 9s.
 * Cooldown is charged immediately once validation passes. Abilities may be cast in prep.
 */
export function castAbility(state: GameState, abilityId: AbilityId, x?: number, y?: number): CommandResult {
  const def = ABILITIES[abilityId];
  if (!def) return failCommand(state, 'Unknown ability');
  if (state.phase !== 'prep' && state.phase !== 'combat') return failCommand(state, 'The battle is over');
  if ((state.abilities[abilityId] ?? 0) > 0) return failCommand(state, `${def.name} is still on cooldown`);

  const map = mapOf(state);
  let tx: number;
  let ty: number;
  if (def.target === 'point') {
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
      return failCommand(state, 'Choose a target point');
    }
    if (x < 0 || x > map.width || y < 0 || y > map.height) {
      return failCommand(state, 'Ability target is outside the map');
    }
    tx = x;
    ty = y;
  } else {
    // Self-cast abilities have no target; the event is anchored at the map centre.
    tx = map.width / 2;
    ty = map.height / 2;
  }

  state.abilities[abilityId] = def.cooldown;
  const radius = def.radius ?? 0;
  const delay = def.target === 'point' ? def.delay ?? 0 : 0;

  if (abilityId === 'rally') {
    const haste = def.hasteDuration ?? 0;
    state.rallyUntil = Math.max(state.rallyUntil, state.time + haste);
    state.events.push({ type: 'abilityCast', abilityId, x: tx, y: ty, radius: 0, delay: 0 });
    return { ok: true };
  }

  if (abilityId === 'starfall') {
    const strike: PendingStrike = {
      id: state.nextStrikeId++,
      abilityId,
      x: tx,
      y: ty,
      radius,
      at: state.time + delay,
      damage: (def.baseDamage ?? 0) + (def.damagePerWave ?? 0) * state.wave,
      slowPct: def.slowPct ?? 0,
      slowDuration: def.slowDuration ?? 0,
    };
    state.pendingStrikes.push(strike);
    state.events.push({ type: 'abilityCast', abilityId, x: tx, y: ty, radius, delay });
    return { ok: true };
  }

  // Nova (and any future immediate point ability with no delay).
  state.events.push({ type: 'abilityCast', abilityId, x: tx, y: ty, radius, delay: 0 });
  state.events.push({ type: 'abilityImpact', abilityId, x: tx, y: ty, radius });
  const r2 = radius * radius + EPS;
  const targets = state.enemies.filter((e) => e.alive && dist2(e.x, e.y, tx, ty) <= r2);
  const damage = (def.baseDamage ?? 0) + (def.damagePerWave ?? 0) * state.wave;
  const school: DamageSchool = 'magic';
  for (const e of targets) applyDamage(state, e, damage, { school, kind: 'ability' });
  if ((def.slowPct ?? 0) > 0 && (def.slowDuration ?? 0) > 0) {
    for (const e of targets) {
      if (e.alive) applySlow(state, e, def.slowPct ?? 0, def.slowDuration ?? 0);
    }
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Wave lifecycle
// ---------------------------------------------------------------------------

function beginWave(state: GameState): void {
  const def = getWaveDef(state.wave);
  state.phase = 'combat';
  state.waveTime = 0;
  state.prepTimer = 0;
  state.spawnQueue = buildSpawnQueue(state.wave);
  state.events.push({ type: 'waveStart', wave: state.wave, name: def.name });
}

function clearWave(state: GameState): void {
  const wave = state.wave;
  const bonus = getWaveClearBonus(wave);
  state.gold += bonus;
  state.stats.goldEarned += bonus;
  state.stats.wavesCleared += 1;
  addScore(state, wave * 100);
  state.events.push({ type: 'waveClear', wave, bonus });

  if (wave >= 20 && !state.endless) {
    state.phase = 'victory';
    state.endedAt = state.time;
    state.prepTimer = 0;
    addScore(state, 2000 + state.lives * 100);
    state.events.push({ type: 'victory', wave, score: state.stats.score });
  } else {
    state.wave = wave + 1;
    state.phase = 'prep';
    state.prepTimer = BETWEEN_PREP_TIME;
    state.prepDuration = BETWEEN_PREP_TIME;
    state.waveTime = 0;
  }
}

/**
 * Advance the simulation by `dtSeconds`. No-op after victory/defeat.
 * dt is clamped to 0.25s and integrated in ≤ 1/30s sub-steps for stability.
 */
export function stepGame(state: GameState, dtSeconds: number): void {
  if (state.phase !== 'prep' && state.phase !== 'combat') return;
  let remaining = Number.isFinite(dtSeconds) ? dtSeconds : 0;
  if (remaining <= 0) return;
  if (remaining > MAX_STEP_SECONDS) remaining = MAX_STEP_SECONDS;

  let guard = 0;
  while (remaining > 1e-9 && (state.phase === 'prep' || state.phase === 'combat') && guard++ < 32) {
    const dt = remaining > MAX_SUBSTEP_SECONDS ? MAX_SUBSTEP_SECONDS : remaining;
    stepOnce(state, dt);
    remaining -= dt;
  }
}

function stepOnce(state: GameState, dt: number): void {
  state.time += dt;

  // Ability cooldowns tick during prep and combat.
  for (const id of ABILITY_ORDER) {
    const cd = state.abilities[id];
    if (cd > 0) state.abilities[id] = cd > dt ? cd - dt : 0;
  }

  // Preparation timer → automatic wave start.
  if (state.phase === 'prep') {
    state.prepTimer = Math.max(0, state.prepTimer - dt);
    if (state.prepTimer <= 0) beginWave(state);
  }

  // Delayed abilities resolve in both prep and combat.
  resolvePendingStrikes(state);
  if (state.phase !== 'combat') return;

  state.waveTime += dt;
  spawnDueEnemies(state);

  if (updateEnemies(state, dt)) return; // defeat set by a leak
  if (state.phase !== 'combat') return;

  updateTowers(state, dt);
  if (state.phase !== 'combat') return;

  // Remove dead / leaked enemies, then test for wave clear.
  state.enemies = state.enemies.filter((e) => e.alive);
  if (state.spawnQueue.length === 0 && state.enemies.length === 0) clearWave(state);
}

// ---------------------------------------------------------------------------
// Public commands
// ---------------------------------------------------------------------------

/** Validate tower placement without mutating state or emitting events. */
export function canPlaceTower(
  state: GameState,
  type: TowerType,
  cellX: number,
  cellY: number,
): PlacementCheck {
  if (state.phase !== 'prep' && state.phase !== 'combat') {
    return { ok: false, reason: 'The battle is over' };
  }
  const def = TOWERS[type];
  if (!def) return { ok: false, reason: 'Unknown tower type' };
  const map = mapOf(state);
  if (
    !Number.isInteger(cellX) ||
    !Number.isInteger(cellY) ||
    cellX < 0 ||
    cellY < 0 ||
    cellX >= map.cols ||
    cellY >= map.rows
  ) {
    return { ok: false, reason: 'Outside the map' };
  }
  const tile = map.terrain[cellY]?.[cellX] ?? '#';
  if (tile !== '.') {
    return { ok: false, reason: tile === '=' ? 'Cannot build on the road' : 'Cannot build on that terrain' };
  }
  if (getTowerAtCell(state, cellX, cellY)) return { ok: false, reason: 'That ground is already taken' };
  const cost = def.levels[0].cost;
  if (state.gold < cost) return { ok: false, reason: 'Not enough gold' };
  return { ok: true };
}

/** Place a level-1 tower on an empty buildable cell. */
export function placeTower(state: GameState, type: TowerType, cellX: number, cellY: number): CommandResult {
  const check = canPlaceTower(state, type, cellX, cellY);
  if (!check.ok) return failCommand(state, check.reason ?? 'Cannot build there');
  const def = TOWERS[type];
  const cost = def.levels[0].cost;
  const center = cellCenter(cellX, cellY);
  const tower: Tower = {
    id: state.nextTowerId++,
    type,
    level: 1,
    mastery: null,
    x: center.x,
    y: center.y,
    cellX,
    cellY,
    targeting: 'first',
    cooldown: 0,
    angle: 0,
    totalSpent: cost,
    damageDone: 0,
    kills: 0,
    shots: 0,
    attackCounter: 0,
    lastShotAt: -1,
    builtAt: state.time,
  };
  state.towers.push(tower);
  state.gold -= cost;
  state.stats.goldSpent += cost;
  state.stats.towersBuilt += 1;
  state.events.push({ type: 'towerPlaced', towerId: tower.id, towerType: type, x: tower.x, y: tower.y });
  return { ok: true, towerId: tower.id };
}

/**
 * Upgrade a tower one tier (1→2→3→4). Reaching level 4 requires choosing a mastery
 * ('a' or 'b') and pays that mastery's cost. The `mastery` argument is ignored below
 * level 3.
 */
export function upgradeTower(state: GameState, towerId: number, mastery?: MasteryId): CommandResult {
  if (state.phase !== 'prep' && state.phase !== 'combat') {
    return failCommand(state, 'The battle is over');
  }
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower) return failCommand(state, 'Tower not found');
  const def = TOWERS[tower.type];

  let cost: number;
  if (tower.level === 1) {
    cost = def.levels[1].cost;
  } else if (tower.level === 2) {
    cost = def.levels[2].cost;
  } else if (tower.level === 3) {
    if (mastery !== 'a' && mastery !== 'b') return failCommand(state, 'Choose a mastery');
    cost = def.masteries[mastery].cost;
  } else {
    return failCommand(state, 'Tower is already at its mastery');
  }

  if (state.gold < cost) return failCommand(state, 'Not enough gold');

  state.gold -= cost;
  state.stats.goldSpent += cost;
  tower.totalSpent += cost;

  if (tower.level === 1) {
    tower.level = 2;
  } else if (tower.level === 2) {
    tower.level = 3;
  } else {
    tower.level = 4;
    tower.mastery = mastery as MasteryId;
  }

  state.events.push({
    type: 'towerUpgraded',
    towerId: tower.id,
    towerType: tower.type,
    level: tower.level,
    mastery: tower.mastery,
    x: tower.x,
    y: tower.y,
  });
  return { ok: true, towerId: tower.id };
}

/** Refund = floor(totalSpent × 0.7). */
export function getSellValue(tower: Tower): number {
  return Math.floor(tower.totalSpent * 0.7);
}

/** Sell a tower for 70% of everything spent on it. */
export function sellTower(state: GameState, towerId: number): CommandResult {
  if (state.phase !== 'prep' && state.phase !== 'combat') {
    return failCommand(state, 'The battle is over');
  }
  const index = state.towers.findIndex((t) => t.id === towerId);
  if (index < 0) return failCommand(state, 'Tower not found');
  const tower = state.towers[index];
  const refund = getSellValue(tower);
  state.towers.splice(index, 1);
  state.gold += refund;
  state.events.push({
    type: 'towerSold',
    towerId: tower.id,
    towerType: tower.type,
    x: tower.x,
    y: tower.y,
    refund,
  });
  return { ok: true, towerId: tower.id, refund };
}

/** Change a tower's targeting priority. */
export function setTargeting(state: GameState, towerId: number, mode: TargetingMode): CommandResult {
  if (state.phase !== 'prep' && state.phase !== 'combat') {
    return failCommand(state, 'The battle is over');
  }
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower) return failCommand(state, 'Tower not found');
  if (mode !== 'first' && mode !== 'last' && mode !== 'strong' && mode !== 'near') {
    return failCommand(state, 'Invalid targeting mode');
  }
  tower.targeting = mode;
  return { ok: true, towerId: tower.id };
}

/**
 * Call the upcoming wave during prep: grants `ceil(prepTimer)` gold (non-negative) and
 * starts combat immediately. Only valid during prep.
 */
export function startNextWave(state: GameState): CommandResult {
  if (state.phase !== 'prep') {
    return failCommand(state, state.phase === 'combat' ? 'A wave is already in progress' : 'The battle is over');
  }
  const bonus = Math.max(0, Math.ceil(state.prepTimer));
  state.gold += bonus;
  state.stats.goldEarned += bonus;
  state.prepTimer = 0;
  beginWave(state);
  return { ok: true, bonus };
}

/**
 * Continue a victorious run into Endless: wave 21, 12s prep, same gold/lives/score.
 * Only valid from `phase === 'victory'`.
 */
export function continueEndless(state: GameState): CommandResult {
  if (state.phase !== 'victory') {
    return failCommand(state, 'Endless can only begin after victory');
  }
  state.phase = 'prep';
  state.wave = 21;
  state.endless = true;
  state.prepTimer = BETWEEN_PREP_TIME;
  state.prepDuration = BETWEEN_PREP_TIME;
  state.waveTime = 0;
  state.endedAt = null;
  state.enemies = [];
  state.spawnQueue = [];
  state.pendingStrikes = [];
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Queries & events
// ---------------------------------------------------------------------------

/** Return and clear the queued events. */
export function drainEvents(state: GameState): GameState['events'] {
  const events = state.events;
  state.events = [];
  return events;
}

/** Tower on a grid cell, or null. */
export function getTowerAtCell(state: GameState, cellX: number, cellY: number): Tower | null {
  for (const t of state.towers) {
    if (t.cellX === cellX && t.cellY === cellY) return t;
  }
  return null;
}

/** World-space hit test: nearest tower within ~28px of (x, y), or null. */
export function getTowerAt(state: GameState, x: number, y: number): Tower | null {
  const r2 = TOWER_HIT_RADIUS * TOWER_HIT_RADIUS + EPS;
  let best: Tower | null = null;
  let bestDist = Infinity;
  for (const t of state.towers) {
    const d = dist2(x, y, t.x, t.y);
    if (d > r2) continue;
    if (best === null || d < bestDist - 1e-9 || (Math.abs(d - bestDist) <= 1e-9 && t.id < best.id)) {
      best = t;
      bestDist = d;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Game creation
// ---------------------------------------------------------------------------

/** Create a fresh game in the first (30s) preparation phase. */
export function createGame(config: GameConfig): GameState {
  const map = MAPS[config.mapId];
  const diff = DIFFICULTIES[config.difficulty];
  if (!map || !diff) throw new Error(`Unknown map or difficulty: ${config.mapId}/${config.difficulty}`);
  const endless = config.endless === true;
  const gold = Math.round(map.gold * diff.goldMult);
  const lives = Math.max(1, Math.round(map.lives * diff.livesMult));

  return {
    version: 1,
    mapId: config.mapId,
    difficulty: config.difficulty,
    phase: 'prep',
    wave: endless ? 21 : 1,
    prepTimer: START_PREP_TIME,
    prepDuration: START_PREP_TIME,
    time: 0,
    waveTime: 0,
    gold,
    lives,
    maxLives: lives,
    enemies: [],
    towers: [],
    nextEnemyId: 1,
    nextTowerId: 1,
    nextStrikeId: 1,
    abilities: { nova: 0, starfall: 0, rally: 0 },
    rallyUntil: 0,
    pendingStrikes: [],
    spawnQueue: [],
    endless,
    stats: {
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
    },
    events: [],
    startedAt: 0,
    endedAt: null,
  };
}
