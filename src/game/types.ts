/**
 * Frostfall — shared game contracts.
 *
 * `src/game/` is pure TypeScript (no DOM or React) so the simulation can be
 * unit-tested and even simulated headlessly for balancing.
 */

export type MapId = 'frostgate' | 'sundered' | 'hollowcrown' | 'drownedabbey' | 'cinderforge' | 'rivensky';
export type DifficultyId = 'wanderer' | 'warden' | 'nightmare';
export type TowerType = 'ranger' | 'mortar' | 'frost' | 'storm' | 'hex' | 'ward';
export type EnemyType =
  | 'thrall'
  | 'ghoul'
  | 'acolyte'
  | 'golem'
  | 'wraith'
  | 'dreadknight'
  | 'gravewarden'
  | 'boneTyrant'
  | 'paleMatriarch'
  | 'hollowKing';
export type MasteryId = 'a' | 'b';
export type TargetingMode = 'first' | 'last' | 'strong' | 'near';
export type DamageSchool = 'physical' | 'magic' | 'true';
export type Phase = 'prep' | 'combat' | 'victory' | 'defeat';
export type AbilityId = 'nova' | 'starfall' | 'rally';
export type Biome = 'glacier' | 'twilight' | 'eclipse' | 'drowned' | 'ember' | 'astral';
export type ToastTone = 'frost' | 'fire' | 'gold' | 'danger' | 'spirit';

export interface Vec2 {
  x: number;
  y: number;
}

export interface AuraDef {
  /** Radius in world pixels around the ward tower. */
  radius: number;
  /** Multiplicative bonuses granted to covered friendly towers. */
  damagePct: number;
  rangePct: number;
  ratePct: number;
  /** Optional passive slow applied to enemies inside the aura (0..0.8). */
  slowPct?: number;
}

export interface TowerLevelDef {
  name: string;
  /** Build cost for level 1, upgrade cost for higher levels / masteries. */
  cost: number;
  damage: number;
  /** Attacks per second. 0 for support towers. */
  fireRate: number;
  /** Attack range in world pixels. Support towers report aura radius via getTowerStats. */
  range: number;
  school: DamageSchool;
  /** Full damage is dealt to every enemy within this radius of the impact (mortar). */
  splashRadius?: number;
  /** Slows all enemies in this radius around the primary target (frost). */
  chillRadius?: number;
  /** Extra targets reached by chain lightning. */
  chainCount?: number;
  chainFalloff?: number;
  chainRange?: number;
  /** Ranger volley: extra targets hit by the same attack. */
  bonusTargets?: number;
  bonusTargetPct?: number;
  critChance?: number;
  critMult?: number;
  slowPct?: number;
  slowDuration?: number;
  /** Every Nth attack stuns the primary target. */
  stunEvery?: number;
  stunDuration?: number;
  burnDps?: number;
  burnDuration?: number;
  poisonDps?: number;
  poisonDuration?: number;
  /** Cursed foes take +cursePct damage from every source. */
  cursePct?: number;
  curseDuration?: number;
  bonusVsSlowedPct?: number;
  bonusVsBossPct?: number;
  wardShredPct?: number;
  wardShredDuration?: number;
  /** Execute non-boss enemies whose health falls to/below this fraction after a direct hit. */
  executePct?: number;
  /** Plaguebringer: on death, poison spreads to nearby enemies. */
  plagueRadius?: number;
  aura?: AuraDef;
  description: string;
}

export interface TowerDef {
  type: TowerType;
  name: string;
  role: string;
  tagline: string;
  lore: string;
  color: string;
  levels: [TowerLevelDef, TowerLevelDef, TowerLevelDef];
  masteries: Record<MasteryId, TowerLevelDef>;
  masteryHints: Record<MasteryId, string>;
}

export interface HealAuraDef {
  radius: number;
  /** Fraction of the recipient's maximum health restored per second. */
  healPctPerSec: number;
}

export interface SummonDef {
  /** Trigger when health falls to/below this fraction. */
  hpPct: number;
  enemy: EnemyType;
  count: number;
}

export interface EnemyDef {
  type: EnemyType;
  name: string;
  epithet: string;
  description: string;
  hp: number;
  speed: number;
  /** Physical damage reduction, 0..1. */
  armor: number;
  /** Magic damage reduction, 0..1. */
  ward: number;
  /** Reduces the effect of slows, 0..1. */
  slowResist: number;
  /** Reduces stun/freeze duration, 0..1. */
  ccResist: number;
  bounty: number;
  /** Lives lost if this enemy reaches the gate. */
  leak: number;
  isBoss: boolean;
  size: number;
  color: string;
  regenPctPerSec?: number;
  enrageAt?: number;
  enrageSpeedPct?: number;
  healAura?: HealAuraDef;
  summonAt?: SummonDef[];
}

export interface SpawnGroup {
  type: EnemyType;
  count: number;
  /** Seconds between spawns within the group. */
  interval: number;
  /** Seconds after wave start before the first member spawns. */
  delay: number;
}

export interface WaveDef {
  wave: number;
  name: string;
  subtitle: string;
  groups: SpawnGroup[];
  tip?: string;
  isBoss: boolean;
}

export interface AbilityDef {
  id: AbilityId;
  name: string;
  key: string;
  target: 'point' | 'self';
  cooldown: number;
  color: string;
  description: string;
  radius?: number;
  baseDamage?: number;
  damagePerWave?: number;
  slowPct?: number;
  slowDuration?: number;
  delay?: number;
  hastePct?: number;
  hasteDuration?: number;
}

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  subtitle: string;
  description: string;
  enemyHpMult: number;
  enemySpeedMult: number;
  goldMult: number;
  livesMult: number;
  scoreMult: number;
  tone: string;
}

export interface MapDef {
  id: MapId;
  numeral: string;
  name: string;
  subtitle: string;
  description: string;
  biome: Biome;
  cols: number;
  rows: number;
  cell: number;
  width: number;
  height: number;
  /** Terrain rows of 32 chars: `.` buildable, `=` path, `#` ruin/rock, `F` forest, `R` rock, `~` frozen water. */
  terrain: string[];
  /** Raw center-line waypoints in world pixels. Use samplePath() for movement/drawing. */
  path: Vec2[];
  pathLength: number;
  start: Vec2;
  exit: Vec2;
  hpMult: number;
  speedMult: number;
  gold: number;
  lives: number;
  difficultyLabel: string;
  accent: string;
  unlockAfter: MapId | null;
}

export interface Tower {
  id: number;
  type: TowerType;
  level: 1 | 2 | 3 | 4;
  mastery: MasteryId | null;
  x: number;
  y: number;
  cellX: number;
  cellY: number;
  targeting: TargetingMode;
  /** Seconds until the next attack is ready. */
  cooldown: number;
  angle: number;
  totalSpent: number;
  damageDone: number;
  kills: number;
  shots: number;
  /** Number of attacks issued so far (drives every-Nth effects). */
  attackCounter: number;
  lastShotAt: number;
  builtAt: number;
}

export interface Enemy {
  id: number;
  type: EnemyType;
  hp: number;
  maxHp: number;
  /** Distance travelled along the path in world pixels. */
  distance: number;
  x: number;
  y: number;
  angle: number;
  laneOffset: number;
  /** Base movement speed after map & difficulty multipliers. */
  baseSpeed: number;
  slowPct: number;
  slowUntil: number;
  stunUntil: number;
  burnDps: number;
  burnUntil: number;
  poisonDps: number;
  poisonUntil: number;
  cursePct: number;
  curseUntil: number;
  wardShredPct: number;
  wardShredUntil: number;
  auraSlowPct: number;
  enraged: boolean;
  /** Number of summon thresholds already triggered. */
  summonsDone: number;
  hitUntil: number;
  alive: boolean;
  spawnedAt: number;
}

export interface PendingStrike {
  id: number;
  abilityId: AbilityId;
  x: number;
  y: number;
  radius: number;
  at: number;
  damage: number;
  slowPct: number;
  slowDuration: number;
}

export interface SpawnItem {
  type: EnemyType;
  at: number;
  /** Slot index used for deterministic lane offsets. */
  slot: number;
}

export interface GameStats {
  enemiesKilled: number;
  bossesSlain: number;
  leaks: number;
  livesLost: number;
  goldEarned: number;
  goldSpent: number;
  damageDealt: number;
  towersBuilt: number;
  wavesCleared: number;
  score: number;
}

export type GameEvent =
  | { type: 'waveStart'; wave: number; name: string }
  | { type: 'waveClear'; wave: number; bonus: number }
  | { type: 'victory'; wave: number; score: number }
  | { type: 'defeat'; wave: number }
  | { type: 'enemySpawn'; id: number; enemyType: EnemyType; x: number; y: number; isBoss: boolean }
  | {
      type: 'enemyDamaged';
      id: number;
      x: number;
      y: number;
      amount: number;
      school: DamageSchool;
      crit: boolean;
      kind: 'hit' | 'dot' | 'ability' | 'execute';
    }
  | { type: 'enemyDied'; id: number; enemyType: EnemyType; x: number; y: number; bounty: number; isBoss: boolean }
  | { type: 'enemyLeaked'; id: number; enemyType: EnemyType; leak: number; x: number; y: number }
  | {
      type: 'towerShot';
      towerId: number;
      towerType: TowerType;
      mastery: MasteryId | null;
      x: number;
      y: number;
      targetIds: number[];
      targetX: number;
      targetY: number;
      school: DamageSchool;
      splashRadius: number;
      crit: boolean;
    }
  | { type: 'towerPlaced'; towerId: number; towerType: TowerType; x: number; y: number }
  | { type: 'towerUpgraded'; towerId: number; towerType: TowerType; level: number; mastery: MasteryId | null; x: number; y: number }
  | { type: 'towerSold'; towerId: number; towerType: TowerType; x: number; y: number; refund: number }
  | { type: 'abilityCast'; abilityId: AbilityId; x: number; y: number; radius: number; delay: number }
  | { type: 'abilityImpact'; abilityId: AbilityId; x: number; y: number; radius: number }
  | { type: 'bossSummon'; bossId: number; enemyType: EnemyType; count: number; x: number; y: number }
  | { type: 'bossEnrage'; id: number; x: number; y: number }
  | { type: 'error'; message: string };

export interface GameState {
  version: 1;
  mapId: MapId;
  difficulty: DifficultyId;
  phase: Phase;
  /** Next wave during prep, current wave during combat, last wave after the run ends. 1-based. */
  wave: number;
  prepTimer: number;
  prepDuration: number;
  /** Total active (unpaused) game time in seconds. Drives cooldowns, statuses and effects. */
  time: number;
  waveTime: number;
  gold: number;
  lives: number;
  maxLives: number;
  enemies: Enemy[];
  towers: Tower[];
  nextEnemyId: number;
  nextTowerId: number;
  nextStrikeId: number;
  abilities: Record<AbilityId, number>;
  rallyUntil: number;
  pendingStrikes: PendingStrike[];
  spawnQueue: SpawnItem[];
  endless: boolean;
  stats: GameStats;
  /** Internal event queue. Use drainEvents(); do not render this directly. */
  events: GameEvent[];
  startedAt: number;
  endedAt: number | null;
}

export interface GameConfig {
  mapId: MapId;
  difficulty: DifficultyId;
  /** Start directly in endless mode from wave 21 (used by tests/tools; normally false). */
  endless?: boolean;
}

export interface CommandResult {
  ok: boolean;
  error?: string;
  towerId?: number;
  refund?: number;
  bonus?: number;
}

export interface PlacementCheck {
  ok: boolean;
  reason?: string;
}

export interface EffectiveTowerStats {
  def: TowerLevelDef;
  name: string;
  damage: number;
  fireRate: number;
  range: number;
  school: DamageSchool;
  splashRadius: number;
  chillRadius: number;
  chainCount: number;
  chainFalloff: number;
  chainRange: number;
  bonusTargets: number;
  bonusTargetPct: number;
  critChance: number;
  critMult: number;
  slowPct: number;
  slowDuration: number;
  stunEvery: number;
  stunDuration: number;
  burnDps: number;
  burnDuration: number;
  poisonDps: number;
  poisonDuration: number;
  cursePct: number;
  curseDuration: number;
  bonusVsSlowedPct: number;
  bonusVsBossPct: number;
  wardShredPct: number;
  wardShredDuration: number;
  executePct: number;
  plagueRadius: number;
  aura: AuraDef | null;
  buffDamagePct: number;
  buffRangePct: number;
  buffRatePct: number;
  rallyActive: boolean;
}
