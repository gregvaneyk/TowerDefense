/**
 * FxSystem — event-driven battle effects.
 *
 * Game events (from `pushEvents`) are translated into projectiles, arcs,
 * explosions, rings, decals, particles, coins and floating numbers. The
 * renderer owns the clock and calls `update(dt, state)` each frame; this file
 * has no React or timers of its own.
 */
import type {
  AbilityId,
  DamageSchool,
  EnemyType,
  GameEvent,
  GameState,
  MasteryId,
  Tower,
  TowerType,
  Vec2,
} from '../game/types';
import { TOWERS, getTowerLevelDef } from '../game/data';
import { hash01 } from './rng';
import { TAU, clamp, clamp01, easeOutCubic, easeOutQuad, lerp } from './geom';
import { alpha, SCHOOL_COLORS } from './palette';
import { dotSprite, snowSprite, glowSprite } from './sprites';
import { softBlob } from './terrain';

export interface FxEnv {
  state: GameState;
  showDamageNumbers: boolean;
  reducedMotion: boolean;
  towerOrigin(tower: Tower, tx: number, ty: number): Vec2;
  exit: Vec2;
  entry: Vec2;
  shake(amount: number): void;
  flash(color: string, strength: number): void;
}

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

interface Particle {
  kind: 'dot' | 'spark' | 'smoke' | 'shard' | 'coin' | 'soul' | 'star';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  sizeEnd: number;
  color: string;
  alpha: number;
  grav: number;
  drag: number;
  rot: number;
  vr: number;
  additive: boolean;
  bounceY: number;
  seed: number;
}

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  color: string;
  width: number;
  fill: number;
  layer: 'ground' | 'air';
  ry: number;
  dashed: boolean;
  seed: number;
  ease: number;
  glow: boolean;
}

interface Bolt {
  pts: Vec2[];
  branches: Vec2[][];
  life: number;
  max: number;
  color: string;
  hot: string;
  width: number;
  seed: number;
}

interface Beam {
  x: number;
  y: number;
  w: number;
  h: number;
  life: number;
  max: number;
  color: string;
  hot: string;
  seed: number;
}

interface Decal {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  kind: 'scorch' | 'frost' | 'hex' | 'gold' | 'rune';
  seed: number;
}

interface FloatText {
  x: number;
  y: number;
  vx: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  max: number;
  crit: boolean;
  bold: boolean;
  pop: number;
  delay: number;
}

type ProjKind = 'arrow' | 'mortar' | 'frost' | 'hex';

interface Projectile {
  kind: ProjKind;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  x: number;
  y: number;
  t: number;
  dur: number;
  arc: number;
  angle: number;
  targetId: number | null;
  crit: boolean;
  mastery: MasteryId | null;
  towerType: TowerType;
  level: number;
  splash: number;
  chill: number;
  stun: boolean;
  plague: boolean;
  soul: boolean;
  seed: number;
}

const MAX_PARTICLES_HIGH = 440;
const MAX_PARTICLES_LOW = 160;
const MAX_TEXTS = 72;
const MAX_PROJECTILES = 90;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function findEnemy(state: GameState, id: number) {
  const list = state.enemies;
  for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return undefined;
}

function fmt(n: number): string {
  const v = Math.max(0, Math.round(n));
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function typeColor(t: EnemyType): string {
  switch (t) {
    case 'thrall':
      return '#a8bdd4';
    case 'ghoul':
      return '#c2cba3';
    case 'acolyte':
      return '#7ee0b8';
    case 'golem':
      return '#c1b7a3';
    case 'wraith':
      return '#9ed8ff';
    case 'dreadknight':
      return '#d98c8c';
    case 'gravewarden':
      return '#86d5b0';
    case 'boneTyrant':
      return '#e0c18a';
    case 'paleMatriarch':
      return '#b7c8ff';
    case 'hollowKing':
      return '#d8b5ff';
  }
}

function makeJagged(from: Vec2, to: Vec2, jitter: number, segments: number): Vec2[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts: Vec2[] = [{ x: from.x, y: from.y }];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const off = (Math.random() * 2 - 1) * jitter * Math.sin(t * Math.PI);
    pts.push({ x: from.x + dx * t + nx * off, y: from.y + dy * t + ny * off });
  }
  pts.push({ x: to.x, y: to.y });
  return pts;
}

/* ------------------------------------------------------------------ */
/* FxSystem                                                            */
/* ------------------------------------------------------------------ */

export class FxSystem {
  particles: Particle[] = [];
  rings: Ring[] = [];
  bolts: Bolt[] = [];
  beams: Beam[] = [];
  decals: Decal[] = [];
  texts: FloatText[] = [];
  projectiles: Projectile[] = [];
  lowFx = false;

  private dotAcc = new Map<number, { x: number; y: number; amount: number; age: number; color: string }>();
  /** Seconds since the last "big" spawn, used for micro-throttling. */
  private clock = 0;

  clear(): void {
    this.particles.length = 0;
    this.rings.length = 0;
    this.bolts.length = 0;
    this.beams.length = 0;
    this.decals.length = 0;
    this.texts.length = 0;
    this.projectiles.length = 0;
    this.dotAcc.clear();
  }

  /** Drop transient combat effects but leave lingering ambience to fade (run ended). */
  clearTransient(): void {
    this.projectiles.length = 0;
    this.bolts.length = 0;
    this.beams.length = 0;
    this.dotAcc.clear();
    for (const r of this.rings) r.life = Math.min(r.life, 0.18);
  }

  private get maxParticles(): number {
    return this.lowFx ? MAX_PARTICLES_LOW : MAX_PARTICLES_HIGH;
  }

  /* ---------------- Primitive spawners ------------------------------ */

  private addP(
    kind: Particle['kind'],
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: string,
    extra: Partial<Particle> = {},
  ): void {
    if (this.particles.length >= this.maxParticles) {
      // overwrite the oldest few particles rather than growing unbounded
      this.particles.splice(0, Math.max(4, Math.floor(this.maxParticles * 0.08)));
    }
    this.particles.push({
      kind,
      x,
      y,
      vx,
      vy,
      life,
      max: life,
      size,
      sizeEnd: extra.sizeEnd ?? size * 0.3,
      color,
      alpha: extra.alpha ?? 1,
      grav: extra.grav ?? 0,
      drag: extra.drag ?? 1.6,
      rot: extra.rot ?? Math.random() * TAU,
      vr: extra.vr ?? 0,
      additive: extra.additive ?? (kind === 'dot' || kind === 'spark' || kind === 'soul' || kind === 'star'),
      bounceY: extra.bounceY ?? 1e9,
      seed: extra.seed ?? Math.random() * 1000,
    });
  }

  private addRing(
    x: number,
    y: number,
    r0: number,
    r1: number,
    life: number,
    color: string,
    opts: Partial<Ring> = {},
  ): void {
    this.rings.push({
      x,
      y,
      r0,
      r1,
      life,
      max: life,
      color,
      width: opts.width ?? 4,
      fill: opts.fill ?? 0.08,
      layer: opts.layer ?? 'ground',
      ry: opts.ry ?? 0.92,
      dashed: opts.dashed ?? false,
      seed: opts.seed ?? Math.random() * 1000,
      ease: opts.ease ?? 0.65,
      glow: opts.glow ?? true,
    });
  }

  private addText(
    x: number,
    y: number,
    text: string,
    color: string,
    size: number,
    opts: { crit?: boolean; bold?: boolean; life?: number; vy?: number; delay?: number } = {},
  ): void {
    if (this.texts.length >= MAX_TEXTS) {
      // drop the oldest non-crit number
      let idx = -1;
      for (let i = 0; i < this.texts.length; i++) {
        if (!this.texts[i].crit) {
          idx = i;
          break;
        }
      }
      this.texts.splice(idx >= 0 ? idx : 0, 1);
    }
    this.texts.push({
      x,
      y,
      vx: (hash01(Math.floor(x * 13 + y * 7), 5) - 0.5) * 22,
      vy: opts.vy ?? -46,
      text,
      color,
      size,
      life: opts.life ?? 0.86,
      max: opts.life ?? 0.86,
      crit: opts.crit ?? false,
      bold: opts.bold ?? true,
      pop: 0,
      delay: opts.delay ?? 0,
    });
  }

  private burst(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    life: number,
    size: number,
    kind: Particle['kind'] = 'dot',
    opts: { grav?: number; up?: number; drag?: number; additive?: boolean } = {},
  ): void {
    const n = this.lowFx ? Math.ceil(count * 0.5) : count;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = speed * (0.35 + Math.random() * 0.75);
      this.addP(kind, x + Math.cos(a) * 3, y + Math.sin(a) * 3, Math.cos(a) * sp, Math.sin(a) * sp - (opts.up ?? 0), life * (0.65 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.7), color, {
        grav: opts.grav ?? 0,
        drag: opts.drag ?? 2.2,
        additive: opts.additive,
        sizeEnd: size * 0.25,
      });
    }
  }

  private dust(x: number, y: number, count: number, color = '#cfe3f2', speed = 34, life = 0.6, size = 14): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      this.addP('smoke', x + Math.cos(a) * 4, y + Math.sin(a) * 4, Math.cos(a) * speed * (0.4 + Math.random() * 0.8), Math.sin(a) * speed * 0.6 - 8, life * (0.7 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.6), color, {
        alpha: 0.42,
        drag: 2.2,
        sizeEnd: size * 1.6,
        additive: false,
      });
    }
  }

  private coins(x: number, y: number, count: number, power = 1): void {
    const n = this.lowFx ? Math.ceil(count * 0.6) : count;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.2;
      const sp = (55 + Math.random() * 95) * power;
      this.addP('coin', x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 6, Math.cos(a) * sp, Math.sin(a) * sp, 0.9 + Math.random() * 0.6, 5.6 + Math.random() * 2.6, '#ffd77a', {
        grav: 260,
        drag: 0.6,
        vr: 5 + Math.random() * 8,
        bounceY: y + 12 + Math.random() * 6,
        additive: false,
      });
    }
    // glints
    for (let i = 0; i < Math.min(5, n); i++) {
      this.addP('star', x + (Math.random() - 0.5) * 22, y - Math.random() * 16, (Math.random() - 0.5) * 20, -20 - Math.random() * 26, 0.5 + Math.random() * 0.3, 9 + Math.random() * 6, '#fff0bc', { additive: true, drag: 1 });
    }
    this.addRing(x, y, 4, 26 * power, 0.38, '#ffd98a', { width: 2, fill: 0.06, layer: 'ground' });
  }

  private embers(x: number, y: number, count: number, color = '#ffb066', spread = 1, power = 1): void {
    const n = this.lowFx ? Math.ceil(count * 0.5) : count;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = (25 + Math.random() * 85) * power * spread;
      this.addP('dot', x + (Math.random() - 0.5) * 10, y + (Math.random() - 0.5) * 8, Math.cos(a) * sp, Math.sin(a) * sp * 0.7 - 24, 0.45 + Math.random() * 0.65, 4.4 + Math.random() * 5, i % 3 === 0 ? '#fff2c6' : color, {
        additive: true,
        drag: 1.7,
        sizeEnd: 1,
      });
    }
  }

  private shards(x: number, y: number, count: number, color: string, speed = 100, life = 0.6, size = 6): void {
    const n = this.lowFx ? Math.ceil(count * 0.5) : count;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = speed * (0.35 + Math.random() * 0.8);
      this.addP('shard', x, y, Math.cos(a) * sp, Math.sin(a) * sp - 20, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), color, {
        grav: 150,
        drag: 1.1,
        vr: (Math.random() - 0.5) * 10,
        sizeEnd: size * 0.4,
        additive: false,
      });
    }
  }

  /* ---------------- Event entry point ------------------------------- */

  pushEvent(ev: GameEvent, env: FxEnv): void {
    const state = env.state;
    switch (ev.type) {
      case 'enemyDamaged':
        this.onEnemyDamaged(ev, env);
        break;
      case 'enemyDied':
        this.onEnemyDied(ev, env);
        break;
      case 'enemyLeaked':
        this.onEnemyLeaked(ev, env);
        break;
      case 'towerShot':
        this.onTowerShot(ev, env);
        break;
      case 'towerPlaced':
        this.onTowerPlaced(ev, env);
        break;
      case 'towerUpgraded':
        this.onTowerUpgraded(ev, env);
        break;
      case 'towerSold':
        this.onTowerSold(ev, env);
        break;
      case 'abilityCast':
        this.onAbilityCast(ev, env);
        break;
      case 'abilityImpact':
        this.onAbilityImpact(ev, env);
        break;
      case 'bossSummon':
        this.addRing(ev.x, ev.y, 12, 76, 0.7, '#b48cff', { width: 5, fill: 0.1, layer: 'ground' });
        this.rings.push({ x: ev.x, y: ev.y, r0: 30, r1: 90, life: 0.55, max: 0.55, color: '#8ff2cf', width: 2.5, fill: 0, layer: 'ground', ry: 0.92, dashed: true, seed: 4, ease: 0.6, glow: true });
        this.burst(ev.x, ev.y, 14, '#b48cff', 110, 0.7, 11, 'dot', { up: 30 });
        this.embers(ev.x, ev.y, 10, '#9fe8ff', 1, 1.2);
        env.shake(1.6);
        break;
      case 'bossEnrage':
        this.addRing(ev.x, ev.y, 14, 108, 0.85, '#ff5a4a', { width: 7, fill: 0.12, layer: 'air' });
        this.addRing(ev.x, ev.y, 8, 70, 0.6, '#ffd08a', { width: 3, fill: 0.05, layer: 'air' });
        this.burst(ev.x, ev.y, 26, '#ff7a4a', 190, 0.9, 12, 'dot', { up: 40 });
        this.burst(ev.x, ev.y, 10, '#ffd08a', 140, 0.7, 8, 'spark');
        env.shake(6);
        env.flash('#ff4a3a', 0.18);
        break;
      case 'waveStart':
        this.addRing(env.entry.x + 8, env.entry.y, 10, 70, 0.9, '#8fe8ff', { width: 3, fill: 0.05, layer: 'ground' });
        this.embers(env.entry.x + 10, env.entry.y, 8, '#9fe8ff', 1, 0.8);
        break;
      case 'waveClear':
        this.addRing(env.exit.x - 6, env.exit.y, 8, 54, 0.8, '#ffd98a', { width: 3, fill: 0.07, layer: 'ground' });
        this.embers(env.exit.x - 20, env.exit.y, 12, '#ffd98a', 1, 0.9);
        break;
      case 'victory':
        env.flash('#ffe4a8', 0.22);
        env.shake(3);
        break;
      case 'defeat':
        env.flash('#ff3a3a', 0.26);
        env.shake(5);
        break;
      case 'error':
        break;
      default:
        break;
    }
    void state;
  }

  private onEnemyDamaged(ev: Extract<GameEvent, { type: 'enemyDamaged' }>, env: FxEnv): void {
    const { x, y, amount, school, crit, kind, id } = ev;
    if (kind === 'dot') {
      const acc = this.dotAcc.get(id);
      const col = school === 'magic' ? '#a8d8ff' : school === 'true' ? '#ffe08f' : '#d4e0ee';
      if (acc) {
        acc.amount += amount;
        acc.x = x;
        acc.y = y;
        acc.age = 0;
      } else {
        this.dotAcc.set(id, { x, y, amount, age: 0, color: col });
      }
      return;
    }
    // hit / ability / execute
    if (env.showDamageNumbers) {
      const col = crit ? '#ffe58f' : kind === 'execute' ? '#ffd98a' : kind === 'ability' ? '#fff1cf' : SCHOOL_COLORS[school] ?? '#fff1d6';
      const size = crit ? 27 : kind === 'execute' ? 21 : kind === 'ability' ? 18 : 15.5;
      const jx = (hash01(id * 31 + Math.floor(amount * 17), 2) - 0.5) * 18;
      const jy = (hash01(id * 17 + Math.floor(amount * 7), 9) - 0.5) * 8;
      this.addText(x + jx, y - 14 + jy, fmt(amount), col, size, {
        crit,
        life: crit ? 1.05 : kind === 'ability' ? 0.92 : 0.8,
        vy: crit ? -58 : -48,
      });
      if (crit) {
        this.addP('star', x, y - 16, 0, -26, 0.45, 20, '#ffe9a8', { additive: true, drag: 0.6 });
      }
    }
    // small impact flecks for real hits
    if (!this.lowFx) {
      const fleckColor = school === 'physical' ? '#ffe9c8' : school === 'true' ? '#ffe08a' : '#bfe9ff';
      const n = crit ? 5 : kind === 'ability' ? 4 : 2;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        const sp = 30 + Math.random() * (crit ? 90 : 50);
        this.addP('spark', x, y - 2, Math.cos(a) * sp, Math.sin(a) * sp * 0.7 - 14, 0.2 + Math.random() * 0.16, 4 + Math.random() * 3, fleckColor, { drag: 2.4, additive: true });
      }
    } else if (!this.lowFx) {
      // (kept for clarity)
    }
  }

  private onEnemyDied(ev: Extract<GameEvent, { type: 'enemyDied' }>, env: FxEnv): void {
    const { x, y, enemyType, bounty, isBoss } = ev;
    const col = typeColor(enemyType);
    // flush pending DoT number at the spot
    const acc = this.dotAcc.get(ev.id);
    if (acc && env.showDamageNumbers) {
      this.addText(x + 8, y - 24, fmt(acc.amount), acc.color, 12, { bold: false, life: 0.6, vy: -36, delay: 0.05 });
    }
    this.dotAcc.delete(ev.id);

    // generic soul / dust
    this.dust(x, y, isBoss ? 14 : 4, '#b9cfe0', isBoss ? 90 : 32, 0.7, isBoss ? 24 : 12);
    for (let i = 0; i < (isBoss ? 8 : 2); i++) {
      this.addP('soul', x + (Math.random() - 0.5) * 14, y - 4, (Math.random() - 0.5) * 24, -26 - Math.random() * 34, 0.8 + Math.random() * 0.7, 9 + Math.random() * 7, col, { additive: true, drag: 0.8, sizeEnd: 2 });
    }
    switch (enemyType) {
      case 'thrall':
        this.shards(x, y, 3, '#9fb4c8', 70, 0.5, 4.4);
        this.embers(x, y, 2, col, 1, 0.8);
        break;
      case 'ghoul':
        this.shards(x, y, 4, '#c9d0aa', 80, 0.5, 4);
        this.embers(x, y, 3, '#d8ff8a', 0.8, 0.8);
        break;
      case 'acolyte':
        this.addRing(x, y, 8, 56, 0.6, '#7ee0b8', { width: 3, fill: 0.08, layer: 'ground' });
        this.burst(x, y, 10, '#a8ffd6', 70, 0.8, 9, 'dot', { up: 30 });
        break;
      case 'golem':
        this.shards(x, y, 9, '#c1b7a3', 110, 0.75, 7);
        this.shards(x, y, 5, '#f0ead6', 80, 0.7, 6);
        this.addRing(x, y, 10, 48, 0.5, '#e6dcc2', { width: 3, fill: 0.06, layer: 'ground' });
        env.shake(1.4);
        break;
      case 'wraith':
        this.addRing(x, y, 6, 44, 0.65, '#9ed8ff', { width: 3, fill: 0.06, layer: 'ground' });
        this.burst(x, y, 14, '#bfefff', 65, 1, 10, 'dot', { up: 42 });
        this.addP('soul', x, y - 4, 0, -46, 1.1, 22, '#d8f6ff', { additive: true, drag: 0.5, sizeEnd: 3 });
        break;
      case 'dreadknight':
        this.shards(x, y, 6, '#8892a6', 110, 0.65, 6);
        this.shards(x, y, 4, '#b4434a', 90, 0.6, 5);
        this.embers(x, y, 6, '#ff7a6a', 1, 1);
        env.shake(1.2);
        break;
      case 'gravewarden':
      case 'boneTyrant':
      case 'paleMatriarch':
      case 'hollowKing': {
        // bosses: massive exit
        const power = enemyType === 'hollowKing' ? 1.5 : enemyType === 'paleMatriarch' ? 1.3 : 1.1;
        env.shake(7 * power);
        env.flash(enemyType === 'gravewarden' ? '#a8ffe0' : enemyType === 'paleMatriarch' ? '#cfe2ff' : '#ffe4a8', 0.22);
        this.addRing(x, y, 14, 120 * power, 0.95, '#ffe4a8', { width: 8, fill: 0.12, layer: 'air' });
        this.addRing(x, y, 6, 80 * power, 0.7, '#ffffff', { width: 4, fill: 0.1, layer: 'air' });
        this.addRing(x, y, 10, 60 * power, 0.8, col, { width: 5, fill: 0.08, layer: 'ground' });
        this.burst(x, y, 34, '#ffe4a8', 230 * power, 1, 14, 'dot', { up: 30 });
        this.burst(x, y, 22, col, 180 * power, 0.95, 12, 'dot', { up: 50 });
        this.shards(x, y, 16, col, 160 * power, 0.9, 8);
        this.embers(x, y, 24, col, 1.4, 1.6);
        this.beams.push({ x, y, w: 46 * power, h: 300, life: 0.7, max: 0.7, color: col, hot: '#ffffff', seed: Math.random() * 10 });
        this.decals.push({ x, y, r: 62 * power, life: 9, max: 9, kind: 'gold', seed: Math.random() * 10 });
        break;
      }
    }
    // bounty coins + gold ticker
    const nCoins = clamp(Math.round(bounty / 5), 2, 14);
    this.coins(x, y, nCoins, isBoss ? 1.7 : clamp(bounty / 24, 0.7, 1.35));
    if (bounty >= 20) {
      this.addText(x, y - 34, `+${fmt(bounty)}`, '#ffe08a', isBoss ? 24 : 17, { bold: true, life: 1.15, vy: -36, delay: 0.12 });
    }
    void env;
  }

  private onEnemyLeaked(ev: Extract<GameEvent, { type: 'enemyLeaked' }>, env: FxEnv): void {
    const x = ev.x;
    const y = ev.y;
    this.addRing(x, y, 8, 74, 0.8, '#ff5a4a', { width: 6, fill: 0.14, layer: 'air' });
    this.addRing(x, y, 4, 48, 0.6, '#ffd0a0', { width: 3, fill: 0.08, layer: 'air' });
    this.burst(x, y, 18, '#ff6a5a', 130, 0.75, 10, 'dot', { up: 20 });
    this.embers(x, y, 12, '#ff8a5a', 1.2, 1.2);
    this.addText(x - 30, y - 34, `-${ev.leak}`, '#ff8a80', 22, { bold: true, life: 1.25, vy: -34 });
    env.shake(5);
    env.flash('#ff3a3a', 0.16);
  }

  private onTowerShot(ev: Extract<GameEvent, { type: 'towerShot' }>, env: FxEnv): void {
    const state = env.state;
    const tower = state.towers.find((t) => t.id === ev.towerId);
    const target: Vec2 = { x: ev.targetX, y: ev.targetY };
    const origin: Vec2 = tower ? env.towerOrigin(tower, target.x, target.y) : { x: ev.x, y: ev.y - 38 };
    const lvl = tower?.level ?? (ev.mastery ? 4 : 1);
    const def = getTowerLevelDef(TOWERS[ev.towerType], lvl, ev.mastery);
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const dist = Math.hypot(dx, dy) || 1;
    const a = Math.atan2(dy, dx);
    const seed = Math.random() * 1000;
    const nonCrit = ev.crit;

    const extraTargets: Vec2[] = [];
    const ids = ev.targetIds ?? [];
    for (let i = 0; i < ids.length; i++) {
      const e = findEnemy(state, ids[i]);
      if (e) extraTargets.push({ x: e.x, y: e.y });
      else if (i === 0) extraTargets.push(target);
    }
    if (extraTargets.length === 0) extraTargets.push(target);

    switch (ev.towerType) {
      case 'ranger': {
        // one arrow per target hit; the primary uses the reported target point
        const targets = extraTargets.slice(0, Math.max(1, ids.length));
        const n = Math.max(1, targets.length);
        for (let i = 0; i < n; i++) {
          const tp = i === 0 ? target : targets[i];
          if (!tp) continue;
          const dur = clamp(Math.hypot(tp.x - origin.x, tp.y - origin.y) / 620, 0.08, 0.24);
          this.projectiles.push({
            kind: 'arrow', sx: origin.x, sy: origin.y, tx: tp.x, ty: tp.y, x: origin.x, y: origin.y,
            t: -i * 0.025, dur, arc: 0, angle: a, targetId: i === 0 ? ids[0] ?? null : null,
            crit: nonCrit, mastery: ev.mastery, towerType: 'ranger', level: lvl,
            splash: 0, chill: 0, stun: false, plague: false, soul: false, seed,
          });
        }
        // bowstring twang / feather puff
        this.addP('spark', origin.x, origin.y, Math.cos(a) * 30, Math.sin(a) * 30, 0.14, 8, '#e9f7e6', { additive: true, drag: 2 });
        if (ev.crit) this.addP('star', origin.x + Math.cos(a) * 10, origin.y + Math.sin(a) * 10, 0, -10, 0.3, 14, '#ffe6a0', { additive: true, drag: 0.5 });
        break;
      }
      case 'mortar': {
        const splash = ev.splashRadius || def.splashRadius || 54;
        const dur = clamp(dist / 360, 0.34, 0.62);
        this.projectiles.push({
          kind: 'mortar', sx: origin.x, sy: origin.y, tx: target.x, ty: target.y, x: origin.x, y: origin.y,
          t: 0, dur, arc: 34 + dist * 0.14, angle: a, targetId: null,
          crit: nonCrit, mastery: ev.mastery, towerType: 'mortar', level: lvl,
          splash, chill: 0, stun: false, plague: false, soul: false, seed,
        });
        // muzzle flash
        this.embers(origin.x + Math.cos(a) * 14, origin.y + Math.sin(a) * 14, 8, ev.mastery === 'b' ? '#ffe0a8' : '#ffb066', 0.9, 1.2);
        this.addP('star', origin.x + Math.cos(a) * 16, origin.y + Math.sin(a) * 16, Math.cos(a) * 20, Math.sin(a) * 20, 0.2, 26, '#ffd08a', { additive: true, drag: 2 });
        this.dust(origin.x, origin.y + 4, 3, '#d8e6f2', 28, 0.5, 12);
        env.shake(ev.mastery === 'a' ? 1.4 : 1.1);
        break;
      }
      case 'frost': {
        const dur = clamp(dist / 640, 0.12, 0.26);
        this.projectiles.push({
          kind: 'frost', sx: origin.x, sy: origin.y, tx: target.x, ty: target.y, x: origin.x, y: origin.y,
          t: 0, dur, arc: 0, angle: a, targetId: ids[0] ?? null,
          crit: nonCrit, mastery: ev.mastery, towerType: 'frost', level: lvl,
          splash: 0, chill: def.chillRadius ?? 56,
          stun: !!def.stunEvery && (tower?.attackCounter ?? 0) % def.stunEvery === 0,
          plague: false, soul: false, seed,
        });
        this.embers(origin.x, origin.y, 5, '#bff4ff', 0.7, 0.8);
        break;
      }
      case 'storm': {
        // chain lightning: origin → target 0 → target 1 → ...
        const chain: Vec2[] = [];
        if (ids.length > 0) {
          for (const id of ids) {
            const e = findEnemy(state, id);
            if (e) chain.push({ x: e.x, y: e.y });
          }
        }
        if (chain.length === 0) chain.push(target);
        const strong = ev.mastery === 'b';
        const towerColor = strong ? '#ffe0a8' : '#a8d4ff';
        let prev = origin;
        this.addP('star', origin.x, origin.y, 0, 0, 0.22, 30, '#e8f6ff', { additive: true, drag: 1 });
        for (let i = 0; i < chain.length; i++) {
          const to = chain[i];
          const d = Math.hypot(to.x - prev.x, to.y - prev.y);
          const core = strong && i === 0 ? 4.6 : 2.6 + (ev.mastery === 'a' ? 0.4 : 0);
          this.bolts.push({
            pts: makeJagged(prev, to, Math.min(18, 6 + d * 0.07), 7),
            branches: [makeJagged({ x: lerp(prev.x, to.x, 0.3), y: lerp(prev.y, to.y, 0.3) }, { x: lerp(prev.x, to.x, 0.7) + (Math.random() - 0.5) * 34, y: lerp(prev.y, to.y, 0.7) + (Math.random() - 0.5) * 34 }, 8, 4)],
            life: 0.24 + Math.random() * 0.08,
            max: 0.3,
            color: '#9cc8ff',
            hot: '#ffffff',
            width: core,
            seed,
          });
          if (strong) {
            this.bolts.push({
              pts: makeJagged(prev, to, Math.min(22, 9 + d * 0.06), 9),
              branches: [],
              life: 0.3,
              max: 0.3,
              color: '#ffd98a',
              hot: '#fff6dc',
              width: 1.6,
              seed: seed + 3,
            });
          }
          // impact bloom
          this.addP('star', to.x, to.y, 0, -8, 0.26, strong ? 34 : 24, towerColor, { additive: true, drag: 1 });
          this.burst(to.x, to.y, 5, towerColor, 80, 0.32, 6, 'spark');
          this.embers(to.x, to.y, 3, '#cfe9ff', 0.7, 0.9);
          prev = to;
        }
        env.shake(strong ? 2.2 : 1);
        break;
      }
      case 'hex': {
        const dur = clamp(dist / 560, 0.16, 0.3);
        this.projectiles.push({
          kind: 'hex', sx: origin.x, sy: origin.y, tx: target.x, ty: target.y, x: origin.x, y: origin.y,
          t: 0, dur, arc: 0, angle: a, targetId: ids[0] ?? null,
          crit: nonCrit, mastery: ev.mastery, towerType: 'hex', level: lvl,
          splash: 0, chill: 0, stun: false,
          plague: ev.mastery === 'a', soul: ev.mastery === 'b', seed,
        });
        this.embers(origin.x, origin.y, 5, ev.mastery === 'a' ? '#b8ff7a' : '#d0a8ff', 0.7, 0.8);
        break;
      }
      default:
        break;
    }
  }

  private onTowerPlaced(ev: Extract<GameEvent, { type: 'towerPlaced' }>, env: FxEnv): void {
    this.addRing(ev.x, ev.y + 4, 8, 42, 0.55, '#ffe0a0', { width: 4, fill: 0.1, layer: 'ground' });
    this.addRing(ev.x, ev.y + 4, 4, 30, 0.45, '#ffffff', { width: 2, fill: 0.06, layer: 'ground' });
    this.dust(ev.x, ev.y + 6, 10, '#d8e6f2', 46, 0.65, 15);
    this.embers(ev.x, ev.y - 6, 10, '#ffe0a0', 1, 1);
    this.shards(ev.x, ev.y, 6, '#c9b68a', 80, 0.55, 4);
    env.shake(1.2);
  }

  private onTowerUpgraded(ev: Extract<GameEvent, { type: 'towerUpgraded' }>, env: FxEnv): void {
    const gold = ev.mastery === 'b' ? '#cfe2ff' : ev.mastery === 'a' ? '#ffe6a8' : '#ffd98a';
    this.addRing(ev.x, ev.y + 4, 10, 52, 0.7, gold, { width: 5, fill: 0.1, layer: 'ground' });
    this.addRing(ev.x, ev.y + 4, 4, 34, 0.55, '#ffffff', { width: 2.4, fill: 0.06, layer: 'ground' });
    this.embers(ev.x, ev.y - 8, 18, gold, 1.2, 1.2);
    this.beams.push({ x: ev.x, y: ev.y + 6, w: 26, h: 150, life: 0.45, max: 0.45, color: gold, hot: '#ffffff', seed: Math.random() * 10 });
    this.burst(ev.x, ev.y - 10, 12, gold, 110, 0.6, 8, 'shard', { up: 40 });
    env.shake(1.8);
  }

  private onTowerSold(ev: Extract<GameEvent, { type: 'towerSold' }>, env: FxEnv): void {
    this.dust(ev.x, ev.y + 4, 12, '#c7d5e2', 50, 0.7, 16);
    this.shards(ev.x, ev.y, 8, '#c9b68a', 90, 0.6, 5);
    this.addRing(ev.x, ev.y + 4, 24, 6, 0.4, '#b9c7d6', { width: 3, fill: 0, layer: 'ground' });
    if (ev.refund > 0) {
      this.coins(ev.x, ev.y, 5, 1.2);
      this.addText(ev.x, ev.y - 26, `+${fmt(ev.refund)}`, '#ffe08a', 16, { life: 1, vy: -40 });
    }
    env.shake(0.8);
  }

  private onAbilityCast(ev: Extract<GameEvent, { type: 'abilityCast' }>, env: FxEnv): void {
    if (ev.abilityId === 'starfall') {
      // warning sigil on the ground while the shard falls
      this.addRing(ev.x, ev.y, ev.radius * 0.96, ev.radius, Math.max(0.2, ev.delay), '#ffe08a', { width: 3, fill: 0.05, layer: 'ground', dashed: true, ease: 0 });
      this.addRing(ev.x, ev.y, ev.radius * 0.5, ev.radius * 0.16, Math.max(0.2, ev.delay), '#ffcf7a', { width: 2, fill: 0, layer: 'ground', dashed: true, ease: 0 });
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * TAU;
        const r = ev.radius * (0.4 + Math.random() * 0.5);
        this.addP('star', ev.x + Math.cos(a) * r, ev.y + Math.sin(a) * r * 0.9, -Math.cos(a) * 20, -Math.sin(a) * 20 - 10, 0.5, 8 + Math.random() * 6, '#ffe9b0', { additive: true, drag: 0.8 });
      }
      return;
    }
    if (ev.abilityId === 'rally') {
      const towers = env.state.towers;
      for (const t of towers) {
        this.addRing(t.x, t.y + 4, 8, 54, 0.75, '#ffc46a', { width: 4, fill: 0.1, layer: 'ground' });
        this.addRing(t.x, t.y + 4, 4, 34, 0.55, '#fff0c4', { width: 2, fill: 0.06, layer: 'ground' });
        this.embers(t.x, t.y - 12, 12, '#ffcf7a', 1.2, 1.2);
        this.beams.push({ x: t.x, y: t.y + 6, w: 22, h: 130, life: 0.5, max: 0.5, color: '#ffcf7a', hot: '#fff6de', seed: Math.random() * 10 });
      }
      env.flash('#ffc46a', 0.12);
      env.shake(1.6);
      return;
    }
    // nova: bursts on impact; nothing extra here
  }

  private onAbilityImpact(ev: Extract<GameEvent, { type: 'abilityImpact' }>, env: FxEnv): void {
    const { x, y, radius, abilityId } = ev;
    if (abilityId === 'nova') {
      this.addRing(x, y, 14, radius, 0.62, '#9fe8ff', { width: 7, fill: 0.14, layer: 'air' });
      this.addRing(x, y, 8, radius * 0.72, 0.5, '#ffffff', { width: 3, fill: 0.12, layer: 'air' });
      this.addRing(x, y, 6, radius * 0.9, 0.75, '#5fb8ff', { width: 2.4, fill: 0.04, layer: 'ground' });
      const n = this.lowFx ? 12 : 26;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + Math.random() * 0.2;
        const d = radius * (0.3 + Math.random() * 0.68);
        this.addP('shard', x + Math.cos(a) * 8, y + Math.sin(a) * 8, Math.cos(a) * d * 2.6, Math.sin(a) * d * 2.2 - 20, 0.55 + Math.random() * 0.4, 7 + Math.random() * 7, i % 3 === 0 ? '#ffffff' : '#9fe8ff', { grav: 180, drag: 1.4, vr: (Math.random() - 0.5) * 12, sizeEnd: 2 });
      }
      this.burst(x, y, 16, '#c8f4ff', 150, 0.7, 12, 'dot', { up: 24 });
      this.dust(x, y, 10, '#d8f2ff', 90, 0.8, 22);
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * TAU;
        this.addP('star', x + Math.cos(a) * radius * 0.5, y + Math.sin(a) * radius * 0.46, 0, -22, 0.6, 16 + Math.random() * 10, '#e8fbff', { additive: true, drag: 0.9 });
      }
      this.decals.push({ x, y, r: radius * 0.8, life: 4.2, max: 4.2, kind: 'frost', seed: Math.random() * 10 });
      env.shake(3.2);
      env.flash('#9fe8ff', 0.14);
      return;
    }
    if (abilityId === 'starfall') {
      this.addRing(x, y, 10, radius * 1.25, 0.8, '#ffe08a', { width: 9, fill: 0.16, layer: 'air' });
      this.addRing(x, y, 6, radius, 0.62, '#ffffff', { width: 4, fill: 0.16, layer: 'air' });
      this.addRing(x, y, 8, radius * 1.7, 0.9, '#ffb866', { width: 3, fill: 0.04, layer: 'ground' });
      this.beams.push({ x, y, w: 74, h: 420, life: 0.6, max: 0.6, color: '#ffd58d', hot: '#ffffff', seed: Math.random() * 10 });
      this.beams.push({ x, y, w: 24, h: 420, life: 0.75, max: 0.75, color: '#fff2c8', hot: '#ffffff', seed: Math.random() * 10 });
      this.burst(x, y, 34, '#ffe4a8', 260, 0.95, 14, 'dot', { up: 30 });
      this.burst(x, y, 20, '#fff8e0', 180, 0.8, 9, 'spark');
      this.shards(x, y, 16, '#ffd58d', 220, 0.85, 7);
      this.dust(x, y, 16, '#c9b9a2', 130, 0.9, 26);
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * TAU;
        const r = radius * (0.35 + Math.random() * 0.7);
        this.addP('star', x + Math.cos(a) * r, y + Math.sin(a) * r * 0.9, 0, -20 - Math.random() * 30, 0.7 + Math.random() * 0.4, 14 + Math.random() * 14, '#fff3cf', { additive: true, drag: 0.8 });
      }
      this.decals.push({ x, y, r: radius * 0.85, life: 7, max: 7, kind: 'gold', seed: Math.random() * 10 });
      env.shake(6.5);
      env.flash('#ffe4a8', 0.28);
      return;
    }
    // rally impact (defensive fallback)
    this.addRing(x, y, 8, 70, 0.6, '#ffc46a', { width: 4, fill: 0.1, layer: 'ground' });
  }

  /* ---------------- Ambient embers (torches) ------------------------ */

  ambientEmber(x: number, y: number, color = '#ffb066'): void {
    if (this.particles.length > this.maxParticles * 0.8) return;
    this.addP('dot', x + (Math.random() - 0.5) * 8, y - Math.random() * 4, (Math.random() - 0.5) * 14 - 6, -16 - Math.random() * 24, 0.7 + Math.random() * 0.8, 2.6 + Math.random() * 2.6, color, { additive: true, drag: 0.5, sizeEnd: 0.6 });
  }

  /** A soft healing pulse emanating from a healer's aura. */
  healPulse(x: number, y: number, radius: number, color = '#8ff2c2'): void {
    this.addRing(x, y, 12, radius, 0.95, color, { width: 2.8, fill: 0.05, layer: 'ground', ease: 0.85 });
    this.embers(x, y, 6, color, 1, 0.7);
  }

  ambientSpeck(x: number, y: number, color = '#9fe8ff'): void {
    if (this.particles.length > this.maxParticles * 0.86) return;
    this.addP('dot', x + (Math.random() - 0.5) * 6, y + (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 10, -6 - Math.random() * 12, 0.9 + Math.random() * 0.8, 2.2 + Math.random() * 2.4, color, { additive: true, drag: 0.4, sizeEnd: 0.5 });
  }

  /* ---------------- Update ------------------------------------------ */

  update(dt: number, state: GameState, env: FxEnv): void {
    this.clock += dt;
    // dot number accumulation
    for (const [id, acc] of this.dotAcc) {
      acc.age += dt;
      if (acc.age > 0.36) {
        const e = findEnemy(state, id);
        const px = e ? e.x : acc.x;
        const py = e ? e.y : acc.y;
        if (acc.amount >= 1) {
          this.addText(px + 6, py - 16, fmt(acc.amount), acc.color, 12, { bold: false, life: 0.62, vy: -36 });
        }
        this.dotAcc.delete(id);
      }
    }

    // particles
    const ps = this.particles;
    let w = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.grav * dt;
      if (p.drag > 0) {
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k;
        if (p.grav === 0) p.vy *= k;
      }
      p.rot += p.vr * dt;
      if (p.kind === 'coin' && p.y > p.bounceY && p.vy > 0) {
        p.y = p.bounceY;
        p.vy *= -0.42;
        p.vx *= 0.62;
        if (Math.abs(p.vy) < 24) p.vy = 0;
      }
      ps[w++] = p;
    }
    ps.length = w;

    // rings
    const rs = this.rings;
    w = 0;
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      r.life -= dt;
      if (r.life > 0) rs[w++] = r;
    }
    rs.length = w;

    // bolts / beams / decals
    this.bolts = this.bolts.filter((b) => (b.life -= dt) > 0);
    this.beams = this.beams.filter((b) => (b.life -= dt) > 0);
    this.decals = this.decals.filter((d) => (d.life -= dt) > 0);

    // texts
    const ts = this.texts;
    w = 0;
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      if (t.delay > 0) {
        t.delay -= dt;
        ts[w++] = t;
        continue;
      }
      t.life -= dt;
      if (t.life <= 0) continue;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.vy *= Math.max(0, 1 - 2.4 * dt);
      t.vx *= Math.max(0, 1 - 1.6 * dt);
      t.pop += dt;
      ts[w++] = t;
    }
    ts.length = w;

    // projectiles
    const prs = this.projectiles;
    w = 0;
    for (let i = 0; i < prs.length; i++) {
      const p = prs[i];
      p.t += dt;
      if (p.t < 0) {
        prs[w++] = p;
        continue;
      }
      // soft target tracking for arrows / bolts
      if (p.targetId != null && p.kind !== 'mortar') {
        const e = findEnemy(state, p.targetId);
        if (e) {
          p.tx = e.x;
          p.ty = e.y;
          p.angle = Math.atan2(p.ty - p.sy, p.tx - p.sx);
        }
      }
      const tt = clamp01(p.t / p.dur);
      p.x = lerp(p.sx, p.tx, tt);
      p.y = lerp(p.sy, p.ty, tt);
      if (p.kind === 'arrow' || p.kind === 'frost' || p.kind === 'hex') {
        p.angle = Math.atan2(p.ty - p.sy, p.tx - p.sx);
      }
      // trail particles for magic bolts
      if (p.kind === 'frost' && Math.random() < 0.7) {
        this.addP('dot', p.x + (Math.random() - 0.5) * 5, p.y + (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 16, 6 + Math.random() * 12, 0.3 + Math.random() * 0.2, 5 + Math.random() * 5, '#bff4ff', { additive: true, drag: 1.4, sizeEnd: 0.6 });
      } else if (p.kind === 'hex' && Math.random() < 0.65) {
        const hc = p.mastery === 'a' ? '#a8f06a' : '#c8a0ff';
        this.addP('dot', p.x + (Math.random() - 0.5) * 6, p.y + (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 20, 4 + Math.random() * 16, 0.35 + Math.random() * 0.25, 5 + Math.random() * 5, hc, { additive: true, drag: 1.6, sizeEnd: 0.6 });
      } else if (p.kind === 'mortar' && Math.random() < 0.8) {
        this.addP('dot', p.x + (Math.random() - 0.5) * 4, p.y - Math.sin(tt * Math.PI) * p.arc + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 14, 4 + Math.random() * 10, 0.25 + Math.random() * 0.22, 5 + Math.random() * 5, p.mastery === 'a' ? '#ff9a4a' : '#ffc070', { additive: true, drag: 1.2, sizeEnd: 0.5 });
      }
      if (p.t >= p.dur) {
        this.impact(p, state, env);
        continue;
      }
      prs[w++] = p;
    }
    prs.length = w;
  }

  private impact(p: Projectile, state: GameState, env: FxEnv): void {
    const { tx, ty } = p;
    switch (p.kind) {
      case 'arrow': {
        this.burst(tx, ty, p.crit ? 6 : 3, '#fff0cf', 70, 0.24, 5, 'spark');
        this.addP('dot', tx, ty, 0, -8, 0.2, p.crit ? 22 : 12, p.crit ? '#ffe6a0' : '#fff6e0', { additive: true, drag: 1 });
        break;
      }
      case 'frost': {
        const r = Math.max(22, p.chill);
        this.addRing(tx, ty, 6, r, 0.5, '#9fe8ff', { width: 4, fill: 0.08, layer: 'ground' });
        this.addP('star', tx, ty, 0, 0, 0.3, 34, '#d8f8ff', { additive: true, drag: 1 });
        this.burst(tx, ty, 7, '#c8f4ff', 90, 0.4, 8, 'dot', { up: 10 });
        this.shards(tx, ty, 6, '#d8f8ff', 110, 0.45, 5);
        if (p.mastery === 'a') {
          this.addRing(tx, ty, 4, 26, 0.45, '#ffffff', { width: 3, fill: 0.12, layer: 'air' });
        }
        if (p.stun) {
          this.addRing(tx, ty, 6, 34, 0.5, '#e8fbff', { width: 4, fill: 0.14, layer: 'air' });
          this.burst(tx, ty, 12, '#ffffff', 130, 0.5, 8, 'shard', { up: 12 });
          this.addP('star', tx, ty, 0, -10, 0.4, 38, '#ffffff', { additive: true, drag: 1 });
        }
        if (p.mastery === 'b') {
          this.shards(tx, ty, 10, '#d0f0ff', 150, 0.55, 6);
        }
        break;
      }
      case 'hex': {
        const col = p.mastery === 'a' ? '#a8f06a' : p.mastery === 'b' ? '#cfa8ff' : '#c49bff';
        this.addRing(tx, ty, 5, 26, 0.45, col, { width: 3.4, fill: 0.1, layer: 'ground' });
        this.addP('star', tx, ty, 0, 0, 0.32, 30, col, { additive: true, drag: 1 });
        this.burst(tx, ty, 8, col, 80, 0.45, 7, 'dot', { up: 22 });
        if (p.plague) {
          this.addRing(tx, ty, 10, 76, 0.7, '#a8f06a', { width: 3, fill: 0.06, layer: 'ground', dashed: true });
          this.embers(tx, ty, 10, '#b8ff7a', 1.2, 1);
        }
        if (p.soul) {
          // reaper's mark: a crimson-violet crescent slash
          this.addP('star', tx, ty, 0, -10, 0.34, 44, '#ffd0e0', { additive: true, drag: 1 });
          this.burst(tx, ty, 10, '#ff8aa8', 120, 0.4, 6, 'spark');
          this.addRing(tx, ty, 6, 40, 0.4, '#ff9ab8', { width: 2.6, fill: 0.06, layer: 'air' });
        }
        break;
      }
      case 'mortar': {
        this.explode(tx, ty, p, env);
        break;
      }
    }
    void state;
  }

  private explode(x: number, y: number, p: Projectile, env: FxEnv): void {
    const r = p.splash;
    const dragon = p.mastery === 'a' || (p.mastery == null && p.level >= 2 && p.level < 4 && p.towerType === 'mortar');
    const siege = p.mastery === 'b';
    const big = p.mastery != null;
    const power = big ? 1.25 : 1;

    // rings
    this.addRing(x, y, r * 0.2, r * 1.22, 0.52, dragon ? '#ff9a4a' : '#ffc070', { width: big ? 8 : 5.5, fill: 0.16, layer: 'air' });
    this.addRing(x, y, r * 0.12, r * 0.82, 0.4, '#fff0c8', { width: big ? 4 : 3, fill: 0.22, layer: 'air' });
    this.addRing(x, y, r * 0.2, r * 1.6, 0.75, '#b8a890', { width: 3, fill: 0.05, layer: 'ground' });
    if (siege) {
      this.addRing(x, y, r * 0.2, r * 1.5, 0.6, '#cfe2ff', { width: 5, fill: 0.06, layer: 'air' });
      this.addRing(x, y, r * 0.2, r * 1.1, 0.5, '#ffe0a8', { width: 2.5, fill: 0, layer: 'air', dashed: true });
    }
    // fireball core
    const coreN = this.lowFx ? 9 : 22;
    for (let i = 0; i < coreN; i++) {
      const a = Math.random() * TAU;
      const d = r * (0.2 + Math.random() * 0.75);
      this.addP('dot', x + Math.cos(a) * 6, y + Math.sin(a) * 6, Math.cos(a) * d * 3.2, Math.sin(a) * d * 2.6 - 20, 0.32 + Math.random() * 0.42, 14 + Math.random() * 16, i % 3 === 0 ? '#fff0bc' : i % 3 === 1 ? '#ffb45e' : '#ff7a3c', { additive: true, drag: 2.4, grav: -30, sizeEnd: 2 });
    }
    this.burst(x, y, 16, '#ffd08a', 190 * power, 0.55, 7, 'spark');
    this.embers(x, y, big ? 20 : 12, dragon ? '#ff9a4a' : '#ffc070', 1.3, 1.4);
    this.dust(x, y, big ? 12 : 8, '#6e6258', 70, 0.9, 24);
    this.dust(x, y, 8, '#a99a8a', 110, 0.8, 20);
    this.shards(x, y, siege ? 12 : 5, siege ? '#9fb2c8' : '#5f5448', 150, 0.6, 6);
    this.shards(x, y, 4, '#ffd08a', 120, 0.5, 4);
    this.decals.push({ x, y, r: r * 0.86, life: 6.5, max: 6.5, kind: 'scorch', seed: Math.random() * 10 });
    this.addP('star', x, y, 0, 0, 0.22, r * 2.2, '#fff0c8', { additive: true, drag: 2 });
    this.addRing(x, y, 6, r * 0.64, 0.32, '#ffffff', { width: 3, fill: 0.2, layer: 'air' });
    env.shake(big ? 3.2 : 2.2);
    void p;
  }

  /* ---------------- Draw: ground layer ------------------------------ */

  drawGround(ctx: CanvasRenderingContext2D, time: number): void {
    // decals
    for (const d of this.decals) {
      const a = clamp01(d.life / (d.max * 0.55));
      ctx.save();
      ctx.globalAlpha = a;
      if (d.kind === 'scorch') {
        softBlob(ctx, d.x, d.y, d.r, d.r * 0.8, '#0a0605', 0.72);
        softBlob(ctx, d.x, d.y, d.r * 0.56, d.r * 0.44, '#1c0f0a', 0.8);
        softBlob(ctx, d.x, d.y, d.r * 0.26, d.r * 0.2, '#ff8a44', 0.22);
      } else if (d.kind === 'frost') {
        softBlob(ctx, d.x, d.y, d.r, d.r * 0.82, '#bff0ff', 0.34);
        softBlob(ctx, d.x, d.y, d.r * 0.66, d.r * 0.52, '#e8fbff', 0.32);
        ctx.strokeStyle = alpha('#d8f8ff', 0.5);
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * TAU + d.seed;
          ctx.beginPath();
          ctx.moveTo(d.x + Math.cos(ang) * d.r * 0.2, d.y + Math.sin(ang) * d.r * 0.16);
          ctx.lineTo(d.x + Math.cos(ang) * d.r * (0.55 + (i % 2) * 0.24), d.y + Math.sin(ang) * d.r * (0.45 + (i % 2) * 0.2));
          ctx.stroke();
        }
      } else if (d.kind === 'gold' || d.kind === 'rune') {
        softBlob(ctx, d.x, d.y, d.r, d.r * 0.82, d.kind === 'gold' ? '#ffcf7a' : '#8fe8ff', 0.3);
        ctx.strokeStyle = alpha(d.kind === 'gold' ? '#ffe4a8' : '#bff0ff', 0.6);
        ctx.lineWidth = 1.8;
        const rot = time * 0.3 + d.seed;
        for (let ring = 0; ring < 2; ring++) {
          const rr = d.r * (0.72 - ring * 0.3);
          ctx.beginPath();
          ctx.arc(d.x, d.y, rr, 0, TAU);
          ctx.stroke();
        }
        for (let i = 0; i < 8; i++) {
          const ang = rot + (i / 8) * TAU;
          ctx.beginPath();
          ctx.moveTo(d.x + Math.cos(ang) * d.r * 0.36, d.y + Math.sin(ang) * d.r * 0.36);
          ctx.lineTo(d.x + Math.cos(ang) * d.r * 0.68, d.y + Math.sin(ang) * d.r * 0.68);
          ctx.stroke();
        }
      } else {
        softBlob(ctx, d.x, d.y, d.r, d.r * 0.8, '#7a4bb0', 0.35);
      }
      ctx.restore();
    }

    // ground rings
    ctx.save();
    for (const r of this.rings) {
      if (r.layer !== 'ground') continue;
      const t = 1 - r.life / r.max;
      const e = r.ease > 0 ? easeOutCubic(t) : t;
      const rad = lerp(r.r0, r.r1, e);
      const fade = r.ease > 0 ? 1 - t * t : Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.5 + 0.0001) * (1 - t * 0.35);
      const a = Math.max(0, Math.min(1, fade));
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.scale(1, r.ry);
      if (r.fill > 0) {
        const g = ctx.createRadialGradient(0, 0, rad * 0.35, 0, 0, Math.max(1, rad));
        g.addColorStop(0, alpha(r.color, 0));
        g.addColorStop(0.72, alpha(r.color, r.fill * a * 0.5));
        g.addColorStop(0.95, alpha(r.color, r.fill * a * 1.6));
        g.addColorStop(1, alpha(r.color, r.fill * a * 0.3));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.1, rad), 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = alpha(r.color, a);
      ctx.lineWidth = Math.max(1, r.width * (0.6 + 0.4 * a));
      if (r.dashed) {
        ctx.setLineDash([9, 7]);
        ctx.lineDashOffset = -time * 24;
      }
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.1, rad), 0, TAU);
      ctx.stroke();
      if (r.dashed) ctx.setLineDash([]);
      ctx.restore();
    }
    ctx.restore();
  }

  /* ---------------- Draw: overhead layer ---------------------------- */

  drawOverhead(ctx: CanvasRenderingContext2D, time: number): void {
    ctx.save();
    // air rings (shockwaves, explosions) — additive
    for (const r of this.rings) {
      if (r.layer !== 'air') continue;
      const t = 1 - r.life / r.max;
      const e = r.ease > 0 ? easeOutCubic(t) : t;
      const rad = lerp(r.r0, r.r1, e);
      const a = Math.max(0, Math.min(1, 1 - t * t * 0.95 - t * 0.15));
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.scale(1, r.ry);
      ctx.globalCompositeOperation = 'lighter';
      // soft inner glow
      if (r.fill > 0) {
        const g = ctx.createRadialGradient(0, 0, rad * 0.3, 0, 0, Math.max(1, rad));
        g.addColorStop(0, alpha(r.color, 0));
        g.addColorStop(0.75, alpha(r.color, r.fill * a * 0.6));
        g.addColorStop(1, alpha(r.color, r.fill * a * 1.8));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.1, rad), 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = alpha(r.color, a * 0.95);
      ctx.lineWidth = Math.max(0.6, r.width * (0.35 + 0.65 * (1 - t)));
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.1, rad), 0, TAU);
      ctx.stroke();
      // bright inner edge
      ctx.strokeStyle = alpha('#ffffff', a * 0.55);
      ctx.lineWidth = Math.max(0.5, r.width * 0.28);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.1, rad * 0.985), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // beams (starfall pillar, upgrade light)
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.beams) {
      const t = 1 - b.life / b.max;
      const a = Math.min(1, t * 8) * (1 - t) * (1 - t * 0.25);
      const top = b.y - b.h;
      const g = ctx.createLinearGradient(0, top, 0, b.y);
      g.addColorStop(0, alpha(b.color, 0));
      g.addColorStop(0.45, alpha(b.color, 0.38 * a));
      g.addColorStop(0.86, alpha(b.color, 0.72 * a));
      g.addColorStop(1, alpha(b.color, 0.95 * a));
      ctx.fillStyle = g;
      const w = b.w * (0.65 + 0.35 * (1 - t));
      ctx.beginPath();
      ctx.moveTo(b.x - w * 0.24, top);
      ctx.lineTo(b.x + w * 0.24, top);
      ctx.lineTo(b.x + w * 0.62, b.y);
      ctx.lineTo(b.x - w * 0.62, b.y);
      ctx.closePath();
      ctx.fill();
      // hot core
      const cg = ctx.createLinearGradient(0, top, 0, b.y);
      cg.addColorStop(0, alpha(b.hot, 0));
      cg.addColorStop(0.6, alpha(b.hot, 0.35 * a));
      cg.addColorStop(1, alpha(b.hot, 0.85 * a));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(b.x - w * 0.08, top);
      ctx.lineTo(b.x + w * 0.08, top);
      ctx.lineTo(b.x + w * 0.2, b.y);
      ctx.lineTo(b.x - w * 0.2, b.y);
      ctx.closePath();
      ctx.fill();
      // ground bloom
      const dg = glowSprite(b.color);
      ctx.globalAlpha = a * 0.85;
      const ds = w * 4.4;
      ctx.drawImage(dg, b.x - ds / 2, b.y - ds * 0.34, ds, ds * 0.68);
      ctx.globalAlpha = 1;
    }

    // bolt branches + main arcs
    for (const b of this.bolts) {
      const t = 1 - b.life / b.max;
      const flick = 0.55 + 0.45 * Math.sin(time * 70 + b.seed * 7.3);
      const a = Math.min(1, (1 - t) * 2.4) * (0.6 + 0.4 * flick);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const stroke = (pts: Vec2[], width: number, color: string, alphaMul: number): void => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.globalAlpha = Math.max(0, Math.min(1, a * alphaMul));
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      };
      // outer glow
      stroke(b.pts, b.width * 5.2, alpha(b.color, 0.18), 0.85);
      stroke(b.pts, b.width * 2.6, alpha(b.color, 0.5), 0.95);
      stroke(b.pts, b.width, b.hot, 1);
      for (const br of b.branches) {
        stroke(br, b.width * 1.8, alpha(b.color, 0.42), 0.8);
        stroke(br, b.width * 0.6, b.hot, 0.9);
      }
      ctx.globalAlpha = 1;
      // end blooms
      const end = b.pts[b.pts.length - 1];
      const gs = glowSprite(b.color);
      const ds = 56 * (b.width / 2.6);
      ctx.globalAlpha = a * 0.85;
      ctx.drawImage(gs, end.x - ds / 2, end.y - ds / 2, ds, ds);
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';

    // projectiles
    for (const p of this.projectiles) {
      if (p.t < 0) continue;
      const tt = clamp01(p.t / p.dur);
      if (p.kind === 'arrow') {
        const a = p.angle;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const len = p.crit ? 24 : 20;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(a);
        // trail
        const tg = ctx.createLinearGradient(-len * 1.6, 0, 0, 0);
        tg.addColorStop(0, 'rgba(255,236,190,0)');
        tg.addColorStop(1, p.crit ? 'rgba(255,220,140,0.75)' : 'rgba(255,244,220,0.55)');
        ctx.strokeStyle = tg;
        ctx.lineWidth = p.crit ? 3.2 : 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len * 1.6, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();
        // shaft
        ctx.strokeStyle = '#e8d5aa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(len * 0.72, 0);
        ctx.stroke();
        // head
        ctx.fillStyle = p.crit ? '#fff2c4' : '#dbe8f4';
        ctx.beginPath();
        ctx.moveTo(len * 1.06, 0);
        ctx.lineTo(len * 0.56, -3.2);
        ctx.lineTo(len * 0.66, 0);
        ctx.lineTo(len * 0.56, 3.2);
        ctx.closePath();
        ctx.fill();
        // fletching
        ctx.fillStyle = p.crit ? '#ffd98a' : '#8ee6a8';
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(-len - 5, -3.4);
        ctx.lineTo(-len + 3, -1.2);
        ctx.lineTo(-len - 4, 3.4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        if (p.crit) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.8;
          ctx.drawImage(glowSprite('#ffe0a0'), p.x - 20, p.y - 20, 40, 40);
          ctx.restore();
        }
        void ca;
        void sa;
      } else if (p.kind === 'mortar') {
        const h = Math.sin(tt * Math.PI) * p.arc;
        const px = p.x;
        const py = p.y - h;
        // shadow on the ground
        ctx.save();
        ctx.globalAlpha = 0.5 * (1 - h / (p.arc + 1));
        ctx.fillStyle = '#02040a';
        ctx.beginPath();
        ctx.ellipse(p.x + 3, p.y + 4, 10, 5.4, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
        // shell
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = glowSprite(p.mastery === 'a' ? '#ff8a3c' : '#ffc070');
        ctx.globalAlpha = 0.85;
        ctx.drawImage(g, px - 28, py - 28, 56, 56);
        ctx.restore();
        ctx.fillStyle = '#1b1c22';
        ctx.beginPath();
        ctx.arc(px, py, 6.4, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#3c3f4a';
        ctx.beginPath();
        ctx.arc(px - 1.8, py - 2, 3.2, 0, TAU);
        ctx.fill();
        ctx.fillStyle = p.mastery === 'a' ? '#ffd27a' : '#ffe2a8';
        ctx.beginPath();
        ctx.arc(px + 2.6, py - 2.6, 2.2, 0, TAU);
        ctx.fill();
        // arc trail
        ctx.strokeStyle = alpha(p.mastery === 'a' ? '#ff9a4a' : '#ffc070', 0.34);
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) {
          const t0 = Math.max(0, tt - i * 0.035);
          const h0 = Math.sin(t0 * Math.PI) * p.arc;
          const x0 = lerp(p.sx, p.tx, t0);
          const y0 = lerp(p.sy, p.ty, t0) - h0;
          if (i === 0) ctx.moveTo(x0, y0);
          else ctx.lineTo(x0, y0);
        }
        ctx.stroke();
      } else if (p.kind === 'frost') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.9;
        ctx.drawImage(glowSprite('#9fe8ff'), -26, -26, 52, 52);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        // icy comet
        const g = ctx.createLinearGradient(-22, 0, 12, 0);
        g.addColorStop(0, 'rgba(120,216,255,0)');
        g.addColorStop(1, 'rgba(200,246,255,0.9)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(-2, -4.6);
        ctx.lineTo(6, 0);
        ctx.lineTo(-2, 4.6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e8fbff';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(1, -4);
        ctx.lineTo(-3, 0);
        ctx.lineTo(1, 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(2, -0.6, 1.8, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'hex') {
        const col = p.mastery === 'a' ? '#a8f06a' : p.mastery === 'b' ? '#ff9ab8' : '#c49bff';
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.9;
        const gs = glowSprite(col);
        const ds = p.mastery ? 52 : 42;
        ctx.drawImage(gs, p.x - ds / 2, p.y - ds / 2, ds, ds);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        // swirling mote
        const wob = Math.sin(time * 18 + p.seed) * 2.4;
        ctx.fillStyle = '#14101f';
        ctx.beginPath();
        ctx.arc(p.x + wob, p.y - wob * 0.5, 5.2, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(p.x + wob - 1, p.y - wob * 0.5 - 1, 2, 0, TAU);
        ctx.fill();
        // trailing wisps
        ctx.strokeStyle = alpha(col, 0.55);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x + wob, p.y - wob * 0.5);
        ctx.quadraticCurveTo(p.x - Math.cos(p.angle) * 12, p.y - Math.sin(p.angle) * 12 + 6, p.x - Math.cos(p.angle) * 22, p.y - Math.sin(p.angle) * 22);
        ctx.stroke();
        ctx.restore();
      }
    }

    // particles
    for (const p of this.particles) {
      const k = clamp01(p.life / p.max);
      const fadeIn = p.kind === 'coin' ? Math.min(1, (1 - k) * 10) : 1;
      const alphaMul = Math.min(1, k * 2.2) * fadeIn;
      if (p.kind === 'dot' || p.kind === 'soul') {
        const sp = dotSprite(p.color);
        const size = lerp(p.sizeEnd, p.size, k);
        ctx.globalCompositeOperation = p.additive ? 'lighter' : 'source-over';
        ctx.globalAlpha = alphaMul * p.alpha;
        ctx.drawImage(sp, p.x - size / 2, p.y - size / 2, size, size);
        if (p.kind === 'soul') {
          ctx.globalAlpha = alphaMul * 0.35;
          ctx.drawImage(sp, p.x - size * 0.14, p.y - size * 0.1, size * 0.66, size * 0.66);
        }
        ctx.globalAlpha = 1;
      } else if (p.kind === 'spark') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alphaMul;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.8, p.size * 0.42);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.038, p.y - p.vy * 0.038);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (p.kind === 'smoke') {
        const sp = snowSprite();
        const size = lerp(p.sizeEnd, p.size, easeOutQuad(1 - k));
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = alphaMul * p.alpha * 0.62;
        // darken the snow sprite with a multiply-ish pass; snow sprite is white → tint with alpha
        ctx.drawImage(sp, p.x - size / 2, p.y - size / 2, size, size);
        ctx.globalAlpha = 1;
      } else if (p.kind === 'shard') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = alphaMul;
        const size = lerp(p.sizeEnd, p.size, k);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-size, 0);
        ctx.lineTo(0, -size * 0.5);
        ctx.lineTo(size, 0);
        ctx.lineTo(0, size * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.moveTo(-size, 0);
        ctx.lineTo(0, -size * 0.5);
        ctx.lineTo(size * 0.3, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.globalAlpha = 1;
      } else if (p.kind === 'star') {
        const size = lerp(p.sizeEnd, p.size, k);
        const sp = glowSprite(p.color);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alphaMul * 0.95;
        ctx.drawImage(sp, p.x - size / 2, p.y - size / 2, size, size);
        ctx.globalAlpha = 1;
      } else if (p.kind === 'coin') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = alphaMul;
        const spin = Math.abs(Math.cos(p.rot));
        ctx.save();
        ctx.translate(p.x, p.y);
        // shadow
        ctx.fillStyle = 'rgba(2,5,10,0.4)';
        ctx.beginPath();
        ctx.ellipse(1.6, p.bounceY - p.y + 2.4, p.size * 0.9, p.size * 0.4, 0, 0, TAU);
        ctx.fill();
        ctx.scale(0.28 + 0.72 * spin, 1);
        ctx.fillStyle = '#9a6a24';
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffd772';
        ctx.beginPath();
        ctx.arc(-0.4, -0.5, p.size * 0.84, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff3bd';
        ctx.beginPath();
        ctx.arc(-p.size * 0.28, -p.size * 0.3, p.size * 0.34, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#a06c22';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-p.size * 0.2, 0);
        ctx.lineTo(p.size * 0.26, 0);
        ctx.stroke();
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /* ---------------- Draw: floating numbers -------------------------- */

  drawTexts(ctx: CanvasRenderingContext2D): void {
    if (!this.texts.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const t of this.texts) {
      if (t.delay > 0) continue;
      const k = t.life / t.max;
      const tIn = Math.min(1, t.pop / 0.14);
      const scale = t.crit ? 1.55 - 0.55 * easeOutCubic(tIn) + 0.04 * Math.sin(t.pop * 22) * (1 - tIn) : 0.9 + 0.1 * easeOutCubic(tIn);
      const a = Math.min(1, k * 3) * Math.min(1, tIn * 2.5);
      const size = t.size * scale;
      ctx.globalAlpha = a;
      ctx.font = `${t.crit ? 900 : t.bold ? 800 : 700} ${size.toFixed(1)}px Manrope, 'Segoe UI', sans-serif`;
      ctx.strokeStyle = 'rgba(4,7,14,0.9)';
      ctx.lineWidth = Math.max(2.4, size * 0.17);
      ctx.strokeText(t.text, t.x, t.y);
      if (t.crit) {
        const g = ctx.createLinearGradient(t.x, t.y - size * 0.6, t.x, t.y + size * 0.6);
        g.addColorStop(0, '#fffbe0');
        g.addColorStop(0.45, '#ffe27a');
        g.addColorStop(1, '#ffb84d');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = t.color;
      }
      ctx.fillText(t.text, t.x, t.y);
      if (t.crit) {
        ctx.strokeStyle = 'rgba(255,240,190,0.75)';
        ctx.lineWidth = 1;
        ctx.strokeText(t.text, t.x, t.y);
        ctx.font = `800 ${Math.max(9, size * 0.36).toFixed(1)}px Manrope, sans-serif`;
        ctx.fillStyle = '#fff1c2';
        ctx.strokeStyle = 'rgba(4,7,14,0.9)';
        ctx.lineWidth = 2.6;
        ctx.strokeText('CRITICAL', t.x, t.y - size * 0.72);
        ctx.fillText('CRITICAL', t.x, t.y - size * 0.72);
      }
    }
    ctx.restore();
  }

  /* ---------------- Diagnostics ------------------------------------- */

  get counts(): { particles: number; rings: number; projectiles: number; texts: number; bolts: number } {
    return { particles: this.particles.length, rings: this.rings.length, projectiles: this.projectiles.length, texts: this.texts.length, bolts: this.bolts.length };
  }
}

