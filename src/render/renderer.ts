/**
 * GameRenderer — owns the canvas, the animation loop and the draw order.
 *
 * Frame order:
 *   static map layer → aurora/fog/torch light → fx ground → pending strikes
 *   → heal/boss auras → towers & enemies (y-sorted) → fx overhead
 *   → health bars & statuses → snow / vignette → range rings / ghost / reticle
 *   → tower pips → floating numbers → flash & end-of-run wash.
 *
 * The renderer reads `state` live from the props getter every frame; it never
 * keeps a copy. Visual time (`clock`) runs on its own and freezes combat
 * effects shortly after the run ends.
 */
import type {
  Enemy,
  GameEvent,
  GameState,
  MapDef,
  Phase,
  Tower,
  TowerType,
  Vec2,
} from '../game/types';
import { ABILITIES, ENEMIES } from '../game/data';
import { alpha, BIOMES, TOWER_GLOW, UI } from './palette';
import { TAU, angleLerp, clamp, clamp01, easeOutBack, easeOutCubic, lerp, rr } from './geom';
import { StaticLayer, type StaticMap } from './mapArt';
import { FxSystem, type FxEnv } from './fx';
import {
  Weather,
  drawAurora,
  drawFog,
  drawIceGlints,
  drawTorchLights,
  drawWisps,
} from './weather';
import { glowSprite, vignetteSheet } from './sprites';
import { getTowerSprite } from './towerArt';
import {
  getEnemyFlash,
  getEnemySprite,
  getEnemyTint,
  type EnemyStatusTint,
} from './enemyArt';
import {
  baseTowerRange,
  computeTowerRange,
  defaultPlacementCheck,
  drawAbilityOverlay,
  drawBossSpawnAura,
  drawHoverCell,
  drawPlacementOverlay,
  drawSelectionOverlay,
  drawTowerPips,
  type HoverState,
} from './overlays';
import type { GameCanvasProps, RendererStats } from './types';

export const WORLD_W = 1536;
export const WORLD_H = 864;

const BOSS_AURA: Record<string, string> = {
  gravewarden: '#7ef0c2',
  boneTyrant: '#ffb15e',
  paleMatriarch: '#a8c2ff',
  hollowKing: '#c09cff',
};

const TINT_ALPHA: Record<EnemyStatusTint, number> = {
  slow: 0.58,
  burn: 0.5,
  poison: 0.52,
  curse: 0.52,
  stun: 0.6,
  enrage: 0.48,
};

const ICON_COLORS: Record<string, string> = {
  slow: '#8fe0ff',
  stun: '#fff0a8',
  burn: '#ff9a4a',
  poison: '#9fe870',
  curse: '#c9a0ff',
  enrage: '#ff6a5a',
  shred: '#ffd27a',
};

/* ------------------------------------------------------------------ */
/* Status helpers                                                      */
/* ------------------------------------------------------------------ */

function statusList(e: Enemy, time: number): Array<{ key: string; color: string }> {
  const out: Array<{ key: string; color: string }> = [];
  if (e.enraged) out.push({ key: 'enrage', color: ICON_COLORS.enrage });
  if (e.stunUntil > time) out.push({ key: 'stun', color: ICON_COLORS.stun });
  if (e.curseUntil > time && e.cursePct > 0) out.push({ key: 'curse', color: ICON_COLORS.curse });
  if (e.burnUntil > time && e.burnDps > 0) out.push({ key: 'burn', color: ICON_COLORS.burn });
  if (e.poisonUntil > time && e.poisonDps > 0) out.push({ key: 'poison', color: ICON_COLORS.poison });
  if ((e.slowUntil > time && e.slowPct > 0) || e.auraSlowPct > 0) out.push({ key: 'slow', color: ICON_COLORS.slow });
  if (e.wardShredUntil > time && e.wardShredPct > 0) out.push({ key: 'shred', color: ICON_COLORS.shred });
  return out;
}

function primaryTint(e: Enemy, time: number): EnemyStatusTint | null {
  if (e.stunUntil > time) return 'stun';
  if (e.enraged) return 'enrage';
  if (e.curseUntil > time && e.cursePct > 0) return 'curse';
  if (e.burnUntil > time && e.burnDps > 0) return 'burn';
  if (e.poisonUntil > time && e.poisonDps > 0) return 'poison';
  if ((e.slowUntil > time && e.slowPct > 0) || e.auraSlowPct > 0) return 'slow';
  return null;
}

/* ------------------------------------------------------------------ */
/* Pending starfall strikes (telegraphs)                               */
/* ------------------------------------------------------------------ */

function drawPendingStrikes(ctx: CanvasRenderingContext2D, state: GameState, time: number, reduced: boolean): void {
  const strikes = state.pendingStrikes;
  if (!strikes.length) return;
  const total = ABILITIES.starfall.delay ?? 0.65;
  for (const ps of strikes) {
    const remain = Math.max(0, ps.at - state.time);
    const k = clamp01(1 - remain / total);
    const { x, y, radius } = ps;
    const pulse = 0.7 + 0.3 * Math.sin(time * 14);
    ctx.save();
    ctx.translate(x, y);
    // glowing ground disc
    const g = ctx.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius);
    g.addColorStop(0, alpha('#fff2c8', 0.16 + 0.22 * k));
    g.addColorStop(0.55, alpha('#ffd58d', 0.08 + 0.14 * k));
    g.addColorStop(0.92, alpha('#ffb866', 0.18 + 0.16 * k));
    g.addColorStop(1, alpha('#ffb866', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.fill();
    // outer dashed ring
    ctx.strokeStyle = alpha('#ffe4a8', 0.72 + 0.28 * k);
    ctx.lineWidth = 2.6;
    ctx.setLineDash([13, 9]);
    ctx.lineDashOffset = -time * (reduced ? 8 : 34);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    // inner converging ring
    const innerR = radius * (0.92 - 0.78 * easeOutCubic(k));
    ctx.strokeStyle = alpha('#fff6da', 0.55 + 0.4 * k);
    ctx.lineWidth = 1.6 + 1.6 * k;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1, innerR), 0, TAU);
    ctx.stroke();
    // radial rune spokes
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * TAU + time * 0.6;
      const r0 = radius * 0.56;
      const r1 = radius * 0.8;
      ctx.strokeStyle = alpha('#ffe6b0', 0.6 + 0.3 * k);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      ctx.stroke();
    }
    // countdown arc
    ctx.strokeStyle = alpha('#fff2c8', 0.95);
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, radius - 7, -Math.PI / 2, -Math.PI / 2 + k * TAU);
    ctx.stroke();
    // centre star glyph
    ctx.save();
    ctx.rotate(time * 0.8);
    ctx.fillStyle = alpha('#fff6da', 0.55 + 0.4 * pulse);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const rad = i % 2 === 0 ? 13 + 3 * pulse : 4.6;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // a glint descending: small bright star above the centre
    const fall = 70 * (1 - easeOutCubic(k));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gs = glowSprite('#ffe4a8');
    const ds = 54 + 40 * k;
    ctx.globalAlpha = 0.7 + 0.3 * k;
    ctx.drawImage(gs, -ds / 2, -fs(fall) - ds / 2, ds, ds);
    ctx.restore();
    ctx.fillStyle = alpha('#fffbe8', 0.8 + 0.2 * k);
    ctx.beginPath();
    ctx.arc(0, -fall, 3.4 + 2 * k, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function fs(v: number): number {
  return v;
}

/* ------------------------------------------------------------------ */
/* Boss auras                                                          */
/* ------------------------------------------------------------------ */

function drawBossGroundAura(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  size: number,
  time: number,
  reduced: boolean,
): void {
  const col = BOSS_AURA[e.type] ?? '#c09cff';
  const r = size * 1.04;
  const t = reduced ? time * 0.35 : time;
  ctx.save();
  ctx.translate(e.x, e.y + size * 0.12);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r * 1.22);
  g.addColorStop(0, alpha(col, 0.3));
  g.addColorStop(0.55, alpha(col, 0.13));
  g.addColorStop(1, alpha(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.25, r * 0.86, 0, 0, TAU);
  ctx.fill();
  ctx.setLineDash([17, 12]);
  ctx.lineDashOffset = -t * 20;
  ctx.strokeStyle = alpha(col, 0.62);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.06, r * 0.72, 0, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = alpha('#ffffff', 0.22);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.8, r * 0.54, 0, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + t * 0.3;
    ctx.fillStyle = alpha('#ffffff', 0.75);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.64, 2, 0, TAU);
    ctx.fill();
  }
  if (e.enraged) {
    const er = r * (1.28 + 0.1 * Math.sin(time * 8));
    ctx.strokeStyle = alpha('#ff5a4a', 0.55 + 0.25 * Math.sin(time * 9));
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, er, er * 0.68, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Enemy drawing                                                       */
/* ------------------------------------------------------------------ */

function drawEnemyUnit(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  time: number,
  gameTime: number,
  reduced: boolean,
): void {
  const def = ENEMIES[e.type];
  const size = def.size;
  const isBoss = def.isBoss;
  const age = gameTime - e.spawnedAt;
  if (age < 0) return;
  const sp = getEnemySprite(e.type);

  // shadow on the ground
  ctx.save();
  ctx.fillStyle = e.type === 'wraith' ? 'rgba(2,8,16,0.3)' : 'rgba(2,5,12,0.52)';
  ctx.beginPath();
  ctx.ellipse(e.x + size * 0.08, e.y + size * 0.18, size * (isBoss ? 0.66 : 0.5), size * (isBoss ? 0.38 : 0.27), 0.12, 0, TAU);
  ctx.fill();
  ctx.restore();

  // spawn pop
  let pop = 1;
  if (age < 0.5) pop = isBoss ? 0.35 + 0.65 * easeOutBack(clamp01(age / 0.5)) : 0.55 + 0.45 * clamp01(age / 0.26);
  if (pop <= 0.01) return;

  const ph = e.id * 1.73;
  const stunned = e.stunUntil > time;
  const moving = !stunned;
  const rate = isBoss ? 4.6 : e.type === 'ghoul' || e.type === 'dreadknight' ? 10.5 : 7.8;
  const bob = moving ? Math.sin(gameTime * rate + ph) * (isBoss ? 1.7 : 1.9) : 0;
  const lean = moving ? Math.sin(gameTime * rate * 0.62 + ph * 1.3) * (isBoss ? 0.024 : 0.045) : 0;
  const squash = moving ? 1 + Math.sin(gameTime * rate + ph * 2.2) * 0.018 : 1;

  const tint = primaryTint(e, time);
  const flashK = clamp01((e.hitUntil - gameTime) / 0.14);
  ctx.save();
  ctx.translate(e.x, e.y - bob - (isBoss ? 3 : 0));
  ctx.rotate(e.angle + lean);
  ctx.scale(pop / squash, pop * squash);
  ctx.drawImage(sp.canvas, -sp.extent / 2, -sp.extent / 2, sp.extent, sp.extent);
  if (tint) {
    ctx.globalAlpha = TINT_ALPHA[tint];
    ctx.drawImage(getEnemyTint(e.type, tint), -sp.extent / 2, -sp.extent / 2, sp.extent, sp.extent);
    ctx.globalAlpha = 1;
  }
  if (flashK > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = flashK * 0.92;
    ctx.drawImage(getEnemyFlash(e.type), -sp.extent / 2, -sp.extent / 2, sp.extent, sp.extent);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();

  // enraged bosses smoulder
  if (isBoss && e.enraged) {
    const gs = glowSprite('#ff5a3a');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.3 + 0.14 * Math.sin(time * 9 + ph);
    const ds = size * 3.2;
    ctx.drawImage(gs, e.x - ds / 2, e.y - ds * 0.42, ds, ds);
    ctx.restore();
  }
  // stun stars orbiting the head
  if (stunned) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const a = time * 4.4 + i * 2.1 + ph;
      const sx = e.x + Math.cos(a) * (size * 0.42 + 4);
      const sy = e.y - size * (isBoss ? 0.62 : 0.56) + Math.sin(a) * 4.4;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a * 0.7);
      ctx.fillStyle = '#fff6c8';
      ctx.strokeStyle = 'rgba(8,8,4,0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let j = 0; j < 8; j++) {
        const aa = (j / 8) * TAU;
        const rad = j % 2 === 0 ? 4.6 : 1.8;
        if (j === 0) ctx.moveTo(Math.cos(aa) * rad, Math.sin(aa) * rad);
        else ctx.lineTo(Math.cos(aa) * rad, Math.sin(aa) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  void reduced;
}

/* ------------------------------------------------------------------ */
/* Tower drawing                                                       */
/* ------------------------------------------------------------------ */

function wardCoverage(state: GameState, tower: Tower): { covered: boolean; rate: boolean } {
  if (tower.type === 'ward') return { covered: false, rate: false };
  let covered = false;
  let rate = false;
  for (const w of state.towers) {
    if (w.type !== 'ward') continue;
    const sp = getTowerSprite('ward', w.level, w.mastery);
    // range check uses the aura radius of the ward's level def via range helper
    const radius = computeTowerRange(state, w);
    if (Math.hypot(w.x - tower.x, w.y - tower.y) <= (radius || 0)) {
      covered = true;
      if (sp.tier === '4b' || sp.tier === '2' || sp.tier === '3') rate = true;
    }
  }
  return { covered, rate };
}

function drawTowerUnit(
  ctx: CanvasRenderingContext2D,
  t: Tower,
  state: GameState,
  time: number,
  clock: number,
  dt: number,
  reduced: boolean,
  towerAim: Map<number, number>,
): void {
  const sp = getTowerSprite(t.type, t.level, t.mastery);
  // smoothed aim
  let aim = towerAim.get(t.id);
  if (aim == null) aim = t.angle;
  aim = angleLerp(aim, t.angle, 1 - Math.exp(-dt * 13));
  towerAim.set(t.id, aim);

  const since = state.time - t.lastShotAt;
  const recoil = since >= 0 && since < 0.32 ? Math.exp(-since * 15) : 0;
  const recoilK = t.type === 'mortar' ? 10 : t.type === 'ranger' ? 4.5 : 4;
  const pivotX = t.x + sp.pivot.x;
  const pivotY = t.y + sp.pivot.y;
  const fx = versionHash(t.id);
  const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 2.2 + fx * 6.28);
  const familyGlow = TOWER_GLOW[t.type] ?? '';
  const cover = wardCoverage(state, t);
  const rallying = state.rallyUntil > state.time;

  // warm/cool glow pooling under the tower
  if (familyGlow) {
    const gs = glowSprite(familyGlow);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.16 + 0.08 * pulse;
    const ds = 126;
    ctx.drawImage(gs, t.x - ds / 2, t.y - 10 - ds / 2, ds, ds);
    ctx.restore();
  }
  // ward coverage ring (signal that this tower is empowered)
  if (cover.covered) {
    ctx.save();
    ctx.strokeStyle = alpha(UI.gold, 0.36 + 0.16 * pulse);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(t.x, t.y + 7, 27 + pulse * 2, 14 + pulse, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  // rally haste ring
  if (rallying) {
    const rr2 = 28 + 5 * Math.sin(time * 5 + fx * 6);
    ctx.save();
    ctx.strokeStyle = alpha('#ffd27a', 0.72);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(t.x, t.y + 7, rr2, rr2 * 0.52, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // base sprite
  ctx.drawImage(sp.base, t.x - 120, t.y - 120, 240, 240);

  // head layer
  if (sp.head) {
    if (sp.headMode === 'aim') {
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(aim);
      // recoil pulls the turret back along its aim axis
      ctx.translate(-recoil * recoilK, 0);
      ctx.drawImage(sp.head, -64, -64, 128, 128);
      ctx.restore();
    } else {
      const sway = reduced ? 0 : Math.sin(clock * 1.25 + fx * 6.28) * 0.055 - (recoil * recoilK * 0.01);
      const bobY = reduced ? 0 : Math.sin(clock * 1.6 + fx * 5.1) * 1.3;
      ctx.save();
      ctx.translate(pivotX, pivotY + bobY);
      ctx.rotate(sway);
      ctx.drawImage(sp.head, -64, -64, 128, 128);
      ctx.restore();
    }
  }

  // muzzle flash bloom at fire time for a little extra punch
  if (recoil > 0.35) {
    const col = t.type === 'frost' ? '#9fe8ff' : t.type === 'hex' ? '#c49bff' : t.type === 'storm' ? '#a8d4ff' : '#ffcf8a';
    const gs = glowSprite(col);
    const a = clamp01((recoil - 0.35) / 0.65) * 0.55;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a;
    const ds = t.type === 'mortar' ? 90 : 58;
    ctx.drawImage(gs, pivotX - ds / 2, pivotY - ds / 2, ds, ds);
    ctx.restore();
  }
  // level pips are drawn later (overlay pass)
  void cover.rate;
}

function versionHash(id: number): number {
  const x = Math.sin(id * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/* ------------------------------------------------------------------ */
/* Health bars & status icons                                          */
/* ------------------------------------------------------------------ */

function drawStatusIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  key: string,
  color: string,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = 'rgba(4,7,14,0.92)';
  ctx.fill();
  ctx.strokeStyle = alpha(color, 0.95);
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.35;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const s = r * 0.56;
  switch (key) {
    case 'slow':
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * s, Math.sin(a) * s);
        ctx.lineTo(-Math.cos(a) * s, -Math.sin(a) * s);
        ctx.stroke();
      }
      break;
    case 'stun': {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const rad = i % 2 === 0 ? s * 1.2 : s * 0.4;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'burn':
      ctx.beginPath();
      ctx.moveTo(0, s * 1.15);
      ctx.quadraticCurveTo(-s * 1.05, s * 0.3, -s * 0.2, -s * 0.35);
      ctx.quadraticCurveTo(-s * 0.05, -s * 0.85, 0, -s * 1.2);
      ctx.quadraticCurveTo(s * 0.45, -s * 0.5, s * 0.36, -s * 0.2);
      ctx.quadraticCurveTo(s * 1.05, s * 0.35, 0, s * 1.15);
      ctx.closePath();
      ctx.fill();
      break;
    case 'poison':
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.2);
      ctx.bezierCurveTo(s * 0.9, -s * 0.1, s * 0.95, s * 1, 0, s * 1.05);
      ctx.bezierCurveTo(-s * 0.95, s * 1, -s * 0.9, -s * 0.1, 0, -s * 1.2);
      ctx.fill();
      break;
    case 'curse':
      ctx.beginPath();
      ctx.moveTo(-s * 1.2, 0);
      ctx.quadraticCurveTo(0, -s * 1.1, s * 1.2, 0);
      ctx.quadraticCurveTo(0, s * 1.1, -s * 1.2, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.42, 0, TAU);
      ctx.fill();
      break;
    case 'enrage':
      ctx.lineWidth = 1.8;
      for (const dy of [-s * 0.5, s * 0.35]) {
        ctx.beginPath();
        ctx.moveTo(-s * 0.9, dy + s * 0.5);
        ctx.lineTo(0, dy - s * 0.35);
        ctx.lineTo(s * 0.9, dy + s * 0.5);
        ctx.stroke();
      }
      break;
    case 'shred':
      ctx.beginPath();
      ctx.moveTo(-s, -s * 0.9);
      ctx.lineTo(s, -s * 0.9);
      ctx.lineTo(s, s * 0.1);
      ctx.lineTo(0, s * 1.15);
      ctx.lineTo(-s, s * 0.1);
      ctx.closePath();
      ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-s * 0.65, -s * 0.3);
      ctx.lineTo(s * 0.65, s * 0.45);
      ctx.stroke();
      break;
  }
  ctx.restore();
  void time;
}

function drawEnemyBars(ctx: CanvasRenderingContext2D, state: GameState, time: number, reduced: boolean): void {
  const pulse = reduced ? 0.75 : 0.7 + 0.3 * Math.sin(time * 6);
  for (const e of state.enemies) {
    const def = ENEMIES[e.type];
    const isBoss = def.isBoss;
    const statuses = statusList(e, time);
    const frac = clamp01(e.hp / e.maxHp);
    if (!isBoss && frac >= 0.999 && statuses.length === 0 && e.hitUntil <= state.time) continue;

    if (isBoss) {
      const w = 100;
      const h = 7;
      const x = e.x - w / 2;
      const y = e.y - def.size * 0.96 - 20;
      const col = BOSS_AURA[e.type] ?? '#c09cff';
      // name
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = "700 10.5px Cinzel, 'Times New Roman', serif";
      const label = def.name.toUpperCase();
      ctx.strokeStyle = 'rgba(4,6,12,0.92)';
      ctx.lineWidth = 3.2;
      ctx.strokeText(label, e.x, y - 9);
      ctx.fillStyle = e.enraged ? '#ffc2a8' : '#ffe8c2';
      ctx.fillText(label, e.x, y - 9);
      // crown
      drawCrown(ctx, x + 2, y - 14.6, 5.2, '#ffd98a');
      // frame
      ctx.fillStyle = 'rgba(4,7,14,0.9)';
      ctx.beginPath();
      rr(ctx, x - 2.5, y - 2.5, w + 5, h + 5, 3.2);
      ctx.fill();
      ctx.strokeStyle = alpha('#f4c978', 0.9);
      ctx.lineWidth = 1.3;
      ctx.stroke();
      // fill
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, col);
      g.addColorStop(0.55, '#ffb066');
      g.addColorStop(1, '#ff5a50');
      ctx.save();
      ctx.beginPath();
      rr(ctx, x, y, Math.max(0.01, w * frac), h, 1.8);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.26)';
      ctx.fillRect(x, y, w * frac, h * 0.44);
      ctx.restore();
      // thresholds
      const ths: Array<{ t: number; rage: boolean }> = [];
      if (def.summonAt) for (const s of def.summonAt) ths.push({ t: s.hpPct, rage: false });
      if (def.enrageAt != null) ths.push({ t: def.enrageAt, rage: true });
      for (const th of ths) {
        const tx = x + w * th.t;
        ctx.strokeStyle = th.rage ? 'rgba(255,120,100,0.95)' : 'rgba(255,236,190,0.8)';
        ctx.lineWidth = th.rage ? 1.8 : 1.3;
        ctx.beginPath();
        ctx.moveTo(tx, y - 1.5);
        ctx.lineTo(tx, y + h + 1.5);
        ctx.stroke();
        ctx.fillStyle = th.rage ? '#ff8a6a' : '#ffe8b8';
        ctx.beginPath();
        ctx.moveTo(tx, y - 5.6);
        ctx.lineTo(tx + 2.6, y - 2.4);
        ctx.lineTo(tx - 2.6, y - 2.4);
        ctx.closePath();
        ctx.fill();
      }
      if (e.enraged) {
        ctx.font = '800 8.5px Manrope, sans-serif';
        ctx.fillStyle = alpha('#ff8a6a', 0.72 + 0.28 * pulse);
        ctx.strokeStyle = 'rgba(8,4,4,0.9)';
        ctx.lineWidth = 2.4;
        ctx.strokeText('ENRAGED', e.x, y + h + 12);
        ctx.fillText('ENRAGED', e.x, y + h + 12);
      }
      // statuses above the name
      if (statuses.length) {
        const r = 5;
        const step = r * 2 + 2.4;
        const start = e.x - ((statuses.length - 1) * step) / 2;
        for (let i = 0; i < statuses.length; i++) {
          drawStatusIcon(ctx, start + i * step, y - 24, r, statuses[i].key, statuses[i].color, time);
        }
      }
      ctx.restore();
      continue;
    }

    // regular enemies
    const w = clamp(def.size * 0.92, 26, 42);
    const h = 4.2;
    const x = e.x - w / 2;
    const y = e.y - def.size * 0.76 - 9;
    ctx.save();
    ctx.fillStyle = 'rgba(4,7,14,0.84)';
    ctx.beginPath();
    rr(ctx, x - 1.3, y - 1.3, w + 2.6, h + 2.6, 2.4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#ffc070');
    g.addColorStop(0.6, '#ff8a5e');
    g.addColorStop(1, '#ff4f4f');
    ctx.beginPath();
    rr(ctx, x, y, Math.max(0.01, w * frac), h, 1.6);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    rr(ctx, x, y, Math.max(0.01, w * frac), h * 0.42, 1.2);
    ctx.fill();
    // status icons
    if (statuses.length) {
      const r = 4.8;
      const step = r * 2 + 2;
      const start = e.x - ((statuses.length - 1) * step) / 2;
      for (let i = 0; i < statuses.length; i++) {
        drawStatusIcon(ctx, start + i * step, y - r - 4, r, statuses[i].key, statuses[i].color, time);
      }
    }
    ctx.restore();
  }
}

function drawCrown(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(4,7,14,0.9)';
  ctx.beginPath();
  ctx.moveTo(-s * 1.5, s * 0.7);
  ctx.lineTo(-s * 1.7, -s * 0.4);
  ctx.lineTo(-s * 0.8, s * 0.05);
  ctx.lineTo(0, -s * 0.95);
  ctx.lineTo(s * 0.8, s * 0.05);
  ctx.lineTo(s * 1.7, -s * 0.4);
  ctx.lineTo(s * 1.5, s * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-s * 1.25, s * 0.55);
  ctx.lineTo(-s * 1.4, -s * 0.2);
  ctx.lineTo(-s * 0.66, s * 0.18);
  ctx.lineTo(0, -s * 0.68);
  ctx.lineTo(s * 0.66, s * 0.18);
  ctx.lineTo(s * 1.4, -s * 0.2);
  ctx.lineTo(s * 1.25, s * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(0, -s * 0.68, s * 0.19, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Renderer                                                            */
/* ------------------------------------------------------------------ */

export class GameRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private getProps: () => GameCanvasProps;

  private staticLayer = new StaticLayer();
  private world: StaticMap | null = null;
  private fx = new FxSystem();
  private weather = new Weather(11);

  private raf = 0;
  private ro: ResizeObserver | null = null;
  private lastFrame = 0;

  private clock = 0;
  private gameAccent = '#7dd3fc';
  private endAt: number | null = null;
  private lastStateRef: GameState | null = null;

  // screen mapping (CSS pixels)
  private cssW = 0;
  private cssH = 0;
  private dpr = 1;
  private viewScale = 1;
  private offX = 0;
  private offY = 0;
  private quality = 1.5;

  // interaction
  private hover: HoverState | null = null;

  // visuals
  private towerAim = new Map<number, number>();
  private healNext = new Map<number, number>();
  private shakeMag = 0;
  private flashColor = '#ffffff';
  private flashA = 0;

  // stats
  private fps = 60;
  private frameMs = 0;
  private frameCount = 0;
  private statTimer = 0;

  constructor(canvas: HTMLCanvasElement, getProps: () => GameCanvasProps) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Frostfall renderer: 2D canvas context unavailable');
    this.ctx = ctx;
    this.getProps = getProps;
  }

  mount(): void {
    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(this.canvas);
    }
    this.lastFrame = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.ro = null;
    this.fx.clear();
    this.towerAim.clear();
  }

  /* ---------------- Layout / coordinates ---------------------------- */

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const cw = Math.max(1, rect.width);
    const ch = Math.max(1, rect.height);
    const dpr = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));
    const bw = Math.max(1, Math.round(cw * dpr));
    const bh = Math.max(1, Math.round(ch * dpr));
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
    }
    this.cssW = cw;
    this.cssH = ch;
    this.dpr = dpr;
    this.viewScale = Math.min(cw / WORLD_W, ch / WORLD_H);
    this.offX = (cw - WORLD_W * this.viewScale) / 2;
    this.offY = (ch - WORLD_H * this.viewScale) / 2;
    // Static layer supersampling follows device pixels per world unit.
    this.quality = clamp(Math.ceil(dpr * this.viewScale * 4) / 4, 1.5, 2.5);
    this.grabWorld();
  }

  private grabWorld(): void {
    const props = this.getProps();
    this.world = this.staticLayer.get(props.map, this.quality);
    this.gameAccent = props.map.accent;
  }

  private ensureWorld(): StaticMap {
    const props = this.getProps();
    const q = clamp(Math.ceil(this.dpr * this.viewScale * 4) / 4, 1.5, 2.5);
    this.quality = q;
    const w = this.staticLayer.get(props.map, q);
    this.world = w;
    this.gameAccent = props.map.accent;
    return w;
  }

  clientToWorld(clientX: number, clientY: number): { world: Vec2; cell: { cx: number; cy: number }; inside: boolean } {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left - this.offX) / Math.max(0.0001, this.viewScale);
    const y = (clientY - rect.top - this.offY) / Math.max(0.0001, this.viewScale);
    const props = this.getProps();
    const map = props.map;
    const inside = x >= 0 && y >= 0 && x <= WORLD_W && y <= WORLD_H;
    const cell = {
      cx: clamp(Math.floor(x / map.cell), 0, map.cols - 1),
      cy: clamp(Math.floor(y / map.cell), 0, map.rows - 1),
    };
    return { world: { x, y }, cell, inside };
  }

  setHoverFromClient(clientX: number, clientY: number): void {
    const p = this.clientToWorld(clientX, clientY);
    if (!p.inside) {
      this.hover = null;
      return;
    }
    this.hover = { x: p.world.x, y: p.world.y, cx: p.cell.cx, cy: p.cell.cy, inside: true };
  }

  clearHover(): void {
    this.hover = null;
  }

  getHover(): HoverState | null {
    return this.hover;
  }

  /* ---------------- Events ------------------------------------------ */

  pushEvents(events: GameEvent[]): void {
    if (!events || events.length === 0) return;
    const props = this.getProps();
    let world = this.world;
    if (!world || world.mapId !== props.map.id) world = this.ensureWorld();
    const state = props.state;
    // Refresh any props a buffered event batch needs.
    const env = this.buildEnv(state, world, props);
    for (const ev of events) {
      if (ev.type === 'victory' || ev.type === 'defeat') {
        this.fx.clearTransient();
        if (this.endAt == null) this.endAt = this.clock;
      }
      this.fx.pushEvent(ev, env);
    }
  }

  private buildEnv(state: GameState, world: StaticMap, props: GameCanvasProps): FxEnv {
    return {
      state,
      showDamageNumbers: props.showDamageNumbers,
      reducedMotion: props.reducedMotion,
      towerOrigin: (tower, tx, ty) => {
        const sp = getTowerSprite(tower.type, tower.level, tower.mastery);
        const a = Math.atan2(ty - tower.y, tx - tower.x);
        if (tower.type === 'mortar') {
          const reach = sp.tier === '1' ? 24 : sp.tier === '2' ? 30 : sp.tier === '3' ? 38 : 42;
          return { x: tower.x + Math.cos(a) * reach, y: tower.y + sp.pivot.y + Math.sin(a) * reach * 0.5 - 2 };
        }
        const reach = tower.type === 'ranger' ? 18 : 14;
        return { x: tower.x + sp.pivot.x + Math.cos(a) * reach, y: tower.y + sp.pivot.y + Math.sin(a) * reach * 0.8 };
      },
      exit: { x: world.layout.exit.x, y: world.layout.exit.y },
      entry: { x: world.layout.entry.x, y: world.layout.entry.y },
      shake: (n) => this.addShake(n),
      flash: (c, s) => this.addFlash(c, s),
    };
  }

  private addShake(n: number): void {
    if (this.getProps().reducedMotion) return;
    this.shakeMag = Math.max(this.shakeMag, n);
  }

  private addFlash(color: string, strength: number): void {
    this.flashColor = color;
    this.flashA = Math.max(this.flashA, strength);
  }

  /* ---------------- Frame loop -------------------------------------- */

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    if (document.hidden) {
      this.lastFrame = 0;
      return;
    }
    const t0 = performance.now();
    let dt = this.lastFrame ? (now - this.lastFrame) / 1000 : 1 / 60;
    this.lastFrame = now;
    if (!(dt > 0)) dt = 1 / 60;
    dt = Math.min(0.05, dt);

    const props = this.getProps();
    const state = props.state;
    const map = props.map;
    if (!state || !map) return;

    // Keep canvas in sync with layout / DPR.
    const rect = this.canvas.getBoundingClientRect();
    if (Math.abs(rect.width - this.cssW) > 0.5 || Math.abs(rect.height - this.cssH) > 0.5 || Math.min(2.5, Math.max(1, window.devicePixelRatio || 1)) !== this.dpr) {
      this.resize();
    }
    let world = this.world;
    if (!world || world.mapId !== map.id) {
      world = this.ensureWorld();
      this.fx.clear();
      this.towerAim.clear();
      this.healNext.clear();
      this.endAt = null;
    } else if (world.quality !== this.quality) {
      world = this.ensureWorld();
    }

    // New run (state object replaced): wipe transient visuals.
    if (this.lastStateRef !== state) {
      if (this.lastStateRef !== null) {
        this.fx.clear();
        this.towerAim.clear();
        this.healNext.clear();
        this.endAt = null;
        this.shakeMag = 0;
        this.flashA = 0;
      }
      this.lastStateRef = state;
    }

    this.clock += dt;
    const time = this.clock;

    // End-of-run: settle effects, then freeze combat visuals (weather keeps drifting).
    const ended = state.phase === 'victory' || state.phase === 'defeat';
    if (ended) {
      if (this.endAt == null) {
        this.endAt = time;
        this.fx.clearTransient();
      }
    } else if (this.endAt != null) {
      this.endAt = null;
    }
    const fxFrozen = ended && this.endAt != null && time - this.endAt > 1.1;

    this.fx.lowFx = props.reducedMotion;
    this.weather.setReduced(props.reducedMotion);
    this.weather.update(dt);

    const env = this.buildEnv(state, world, props);
    if (!fxFrozen) this.fx.update(dt, state, env);

    // decay screen shake & flash
    this.shakeMag = Math.max(0, this.shakeMag * Math.max(0, 1 - dt * 7.5) - dt * 1.4);
    this.flashA = Math.max(0, this.flashA - dt * 2.6);

    // heal pulses & housekeeping for tracked maps
    this.updateHealPulses(state, env, time);
    if (this.frameCount % 120 === 0) this.pruneTracked(state);

    this.draw(now, dt, time, props, world, env, fxFrozen);

    // stats
    this.frameCount++;
    this.statTimer += dt;
    if (this.statTimer >= 0.5) {
      const inst = Math.min(240, 1 / Math.max(0.0001, dt));
      this.fps = this.fps * 0.7 + inst * 0.3;
      this.frameMs = this.frameMs * 0.7 + (performance.now() - t0) * 0.3;
      this.statTimer = 0;
    }
  };

  private updateHealPulses(state: GameState, env: FxEnv, time: number): void {
    for (const e of state.enemies) {
      const def = ENEMIES[e.type];
      const aura = def.healAura;
      if (!aura) continue;
      let next = this.healNext.get(e.id);
      if (next == null) {
        next = time + 0.25 + (e.id % 7) * 0.12;
        this.healNext.set(e.id, next);
      }
      if (time >= next) {
        this.healNext.set(e.id, time + 2.2);
        const col = e.type === 'paleMatriarch' ? '#a8c2ff' : '#8ff2c2';
        this.fx.healPulse(e.x, e.y, aura.radius, col);
        void env;
      }
    }
  }

  private pruneTracked(state: GameState): void {
    if (this.towerAim.size > state.towers.length + 8) {
      const ids = new Set(state.towers.map((t) => t.id));
      for (const id of this.towerAim.keys()) if (!ids.has(id)) this.towerAim.delete(id);
    }
    if (this.healNext.size > state.enemies.length + 8) {
      const ids = new Set(state.enemies.map((e) => e.id));
      for (const id of this.healNext.keys()) if (!ids.has(id)) this.healNext.delete(id);
    }
  }

  /* ---------------- Draw -------------------------------------------- */

  private draw(
    now: number,
    dt: number,
    time: number,
    props: GameCanvasProps,
    world: StaticMap,
    env: FxEnv,
    fxFrozen: boolean,
  ): void {
    const ctx = this.ctx;
    const state = props.state;
    const map = props.map;
    const pal = BIOMES[map.biome];
    const reduced = props.reducedMotion;
    const { cssW, cssH, dpr, viewScale, offX, offY } = this;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#03060d';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // world-space transform with letterboxing (canvas itself is 16:9 via CSS)
    ctx.setTransform(dpr * viewScale, 0, 0, dpr * viewScale, dpr * offX, dpr * offY);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_W, WORLD_H);
    ctx.clip();

    // --- shake transform (world layers only) ---
    let shx = 0;
    let shy = 0;
    let zoom = 1;
    if (this.shakeMag > 0.05 && !reduced) {
      const m = Math.min(9, this.shakeMag);
      shx = Math.sin(now * 0.061) * m + Math.sin(now * 0.113 + 1.3) * m * 0.5;
      shy = Math.cos(now * 0.073) * m * 0.8 + Math.sin(now * 0.139) * m * 0.4;
      zoom = 1.012 + m * 0.0015;
    }
    ctx.save();
    if (shx || shy || zoom !== 1) {
      ctx.translate(WORLD_W / 2 + shx, WORLD_H / 2 + shy);
      ctx.scale(zoom, zoom);
      ctx.translate(-WORLD_W / 2, -WORLD_H / 2);
    }

    // 1. Pre-rendered static battlefield
    ctx.drawImage(world.canvas, 0, 0, WORLD_W, WORLD_H);

    // 2. Atmosphere (behind actors so units stay crisp)
    drawAurora(ctx, map.biome, pal, time, reduced);
    drawFog(ctx, map.biome, pal, time, reduced);
    drawIceGlints(ctx, world, time, reduced);
    drawWisps(ctx, world, pal, time, reduced);
    drawTorchLights(ctx, world, pal, time, this.fx, reduced, dt);

    // 3. Ground-level effects
    this.fx.drawGround(ctx, time);
    drawPendingStrikes(ctx, state, time, reduced);

    // boss spawn / ground auras
    for (const e of state.enemies) {
      const def = ENEMIES[e.type];
      if (!def.isBoss) continue;
      drawBossSpawnAura(ctx, e, state.time, time, BOSS_AURA[e.type] ?? '#c09cff');
      drawBossGroundAura(ctx, e, def.size, time, reduced);
    }

    // 4. Towers & enemies, y-sorted so closer things overlap farther ones.
    const order: Array<{ y: number; t?: Tower; e?: Enemy }> = [];
    for (const t of state.towers) order.push({ y: t.y + 6, t });
    for (const e of state.enemies) order.push({ y: e.y + 4, e });
    order.sort((a, b) => a.y - b.y);
    for (const o of order) {
      if (o.t) {
        drawTowerUnit(ctx, o.t, state, time, this.clock, dt, reduced, this.towerAim);
      } else if (o.e) {
        drawEnemyUnit(ctx, o.e, time, state.time, reduced);
      }
    }

    // 5. Overhead effects: lightning, explosions, projectiles, particles
    this.fx.drawOverhead(ctx, time);

    // 6. Health bars, boss bars, status icons
    drawEnemyBars(ctx, state, time, reduced);

    ctx.restore(); // shake

    // 7. Weather in front of actors (some snow in front of everything)
    this.weather.draw(ctx);

    // 8. Cinematic vignette
    ctx.drawImage(vignetteSheet(map.biome), 0, 0, WORLD_W, WORLD_H);

    // 9. Interaction overlays
    const placing = props.placementType != null;
    const hover = this.hover;
    if (!placing) drawHoverCell(ctx, hover, map, state, false, time, reduced);

    const selected = props.selectedTowerId != null ? state.towers.find((t) => t.id === props.selectedTowerId) ?? null : null;
    if (selected) {
      let range: number;
      try {
        range = props.getEffectiveRange ? props.getEffectiveRange(selected) : computeTowerRange(state, selected);
      } catch {
        range = computeTowerRange(state, selected);
      }
      if (range > 0) {
        drawSelectionOverlay(ctx, { tower: selected, range, state, time, reduced });
      }
    }

    if (placing && props.placementType) {
      let valid = true;
      if (hover && hover.inside) {
        try {
          const check = props.checkPlacement
            ? props.checkPlacement(props.placementType, hover.cx, hover.cy)
            : defaultPlacementCheck(state, map, props.placementType, hover.cx, hover.cy);
          valid = check.ok;
        } catch {
          valid = defaultPlacementCheck(state, map, props.placementType, hover.cx, hover.cy).ok;
        }
      }
      drawPlacementOverlay(ctx, {
        state,
        map,
        type: props.placementType,
        hover,
        valid,
        time,
        reduced,
      });
    }

    if (props.activeAbility) {
      drawAbilityOverlay(ctx, { state, map, abilityId: props.activeAbility, hover, time, reduced });
    }

    // 10. Level pips for towers (crisp overlay)
    for (const t of state.towers) drawTowerPips(ctx, t, time, reduced);

    // 11. Floating damage numbers / gold / labels (above everything world-space)
    this.fx.drawTexts(ctx);

    // 12. Full-screen flash & end-of-run wash
    if (this.flashA > 0.005) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.4, this.flashA);
      ctx.fillStyle = this.flashColor;
      ctx.globalCompositeOperation = 'screen';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      ctx.restore();
    }
    this.drawEndOverlay(ctx, state, time, reduced);

    ctx.restore(); // world clip

    // letterbox bars (only visible if the host breaks the 16:9 contract)
    if (offX > 0.5 || offY > 0.5) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#03060d';
      if (offX > 0.5) {
        ctx.fillRect(0, 0, Math.floor(offX * dpr), this.canvas.height);
        ctx.fillRect(Math.ceil((offX + WORLD_W * viewScale) * dpr), 0, this.canvas.width, this.canvas.height);
      }
      if (offY > 0.5) {
        ctx.fillRect(0, 0, this.canvas.width, Math.floor(offY * dpr));
        ctx.fillRect(0, Math.ceil((offY + WORLD_H * viewScale) * dpr), this.canvas.width, this.canvas.height);
      }
    }
    void now;
    void fxFrozen;
  }

  private drawEndOverlay(ctx: CanvasRenderingContext2D, state: GameState, time: number, reduced: boolean): void {
    const phase: Phase = state.phase;
    if (phase === 'victory') {
      const a = 0.14 + 0.05 * (reduced ? 0.5 : Math.sin(time * 1.3));
      const g = ctx.createRadialGradient(WORLD_W * 0.5, WORLD_H * 0.2, 60, WORLD_W * 0.5, WORLD_H * 0.45, WORLD_W * 0.7);
      g.addColorStop(0, alpha('#ffe4a8', a));
      g.addColorStop(0.5, alpha('#ffcf7a', a * 0.5));
      g.addColorStop(1, alpha('#ffcf7a', 0));
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      ctx.restore();
    } else if (phase === 'defeat') {
      const a = 0.2 + 0.06 * (reduced ? 0.5 : Math.sin(time * 1.1));
      ctx.save();
      ctx.fillStyle = alpha('#3a0810', 0.4);
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      const g = ctx.createRadialGradient(WORLD_W / 2, WORLD_H / 2, WORLD_H * 0.25, WORLD_W / 2, WORLD_H / 2, WORLD_W * 0.68);
      g.addColorStop(0, alpha('#1a0308', 0));
      g.addColorStop(1, alpha('#1a0308', 0.7 + a * 0.4));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      ctx.restore();
    }
  }

  /* ---------------- Diagnostics ------------------------------------- */

  getStats(): RendererStats {
    const props = this.getProps();
    const c = this.fx.counts;
    return {
      fps: Math.round(this.fps),
      frameMs: Math.round(this.frameMs * 100) / 100,
      particles: c.particles,
      rings: c.rings,
      projectiles: c.projectiles,
      texts: c.texts,
      enemies: props.state?.enemies.length ?? 0,
      towers: props.state?.towers.length ?? 0,
      quality: this.quality,
      staticBuildMs: Math.round((this.world?.buildMs ?? 0) * 10) / 10,
      canvasWidth: this.canvas.width,
      canvasHeight: this.canvas.height,
      dpr: this.dpr,
    };
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }
}

/* Re-export unused helpers/types so downstream imports stay tidy. */
export { baseTowerRange };
export type { TowerType };
void lerp;
void UI;
