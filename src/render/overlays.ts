/**
 * Canvas-drawn interaction indicators: range rings, hover cell, placement
 * ghost, selection brackets, ability targeting reticle and tower level pips.
 * All of these sit above the world (after weather) so they stay readable.
 */
import type {
  AbilityId,
  GameState,
  MapDef,
  Tower,
  TowerType,
  Vec2,
} from '../game/types';
import { ABILITIES, TOWERS, getTowerLevelDef } from '../game/data';
import { isBuildableCell } from '../game/maps';
import { alpha, UI } from './palette';
import { clamp, TAU, rr } from './geom';
import { getTowerSprite } from './towerArt';

export interface HoverState {
  x: number;
  y: number;
  cx: number;
  cy: number;
  inside: boolean;
}

export interface PlacementCheckResult {
  ok: boolean;
  reason?: string;
}

/* ------------------------------------------------------------------ */
/* Range helpers (match the engine's aura rules)                       */
/* ------------------------------------------------------------------ */

/** Effective attack range (or aura radius for wards) of a tower, including the strongest ward aura. */
export function computeTowerRange(state: GameState, tower: Tower): number {
  const def = getTowerLevelDef(TOWERS[tower.type], tower.level, tower.mastery);
  if (def.aura) return def.aura.radius;
  let range = def.range;
  let bestDamage = -1;
  let bestRadius = -1;
  let bestRangePct = 0;
  for (const w of state.towers) {
    if (w.type !== 'ward' || w.id === tower.id) continue;
    const wdef = getTowerLevelDef(TOWERS.ward, w.level, w.mastery);
    const aura = wdef.aura;
    if (!aura) continue;
    if (Math.hypot(w.x - tower.x, w.y - tower.y) <= aura.radius) {
      if (aura.damagePct > bestDamage || (aura.damagePct === bestDamage && aura.radius > bestRadius)) {
        bestDamage = aura.damagePct;
        bestRadius = aura.radius;
        bestRangePct = aura.rangePct;
      }
    }
  }
  return range * (1 + bestRangePct);
}

/** Range shown while placing a fresh level-1 tower. */
export function baseTowerRange(type: TowerType): number {
  const def = getTowerLevelDef(TOWERS[type], 1, null);
  return def.aura ? def.aura.radius : def.range;
}

/** Local fallback placement validation used when the host does not pass `checkPlacement`. */
export function defaultPlacementCheck(
  state: GameState,
  map: MapDef,
  type: TowerType,
  cx: number,
  cy: number,
): PlacementCheckResult {
  if (state.phase !== 'prep' && state.phase !== 'combat') return { ok: false, reason: 'The vigil is over' };
  if (!isBuildableCell(map, cx, cy)) return { ok: false, reason: 'Cannot build there' };
  if (state.towers.some((t) => t.cellX === cx && t.cellY === cy)) return { ok: false, reason: 'That ground is already claimed' };
  if (state.gold < TOWERS[type].levels[0].cost) return { ok: false, reason: 'Not enough gold' };
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Range ring                                                          */
/* ------------------------------------------------------------------ */

export function drawRangeRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  time: number,
  opts: {
    color: string;
    fill?: number;
    width?: number;
    dashed?: boolean;
    reduced?: boolean;
    ticks?: boolean;
    innerRing?: boolean;
    pulse?: number;
  },
): void {
  const color = opts.color;
  const fill = opts.fill ?? 0.065;
  const width = opts.width ?? 2.2;
  const t = opts.reduced ? 0 : time;
  ctx.save();
  ctx.translate(x, y);
  if (fill > 0) {
    const g = ctx.createRadialGradient(0, 0, Math.max(0, r * 0.5), 0, 0, Math.max(1, r));
    g.addColorStop(0, alpha(color, fill * 0.35));
    g.addColorStop(0.72, alpha(color, fill * 0.7));
    g.addColorStop(0.96, alpha(color, fill * 1.7));
    g.addColorStop(1, alpha(color, fill * 0.4));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.1, r), 0, TAU);
    ctx.fill();
  }
  // soft outer halo
  ctx.strokeStyle = alpha(color, 0.16);
  ctx.lineWidth = width + 7;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
  // rotating dashed main ring
  ctx.strokeStyle = alpha(color, 0.95);
  ctx.lineWidth = width;
  ctx.setLineDash([11, 8]);
  ctx.lineDashOffset = -t * 20;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  // faint solid inner ring
  if (opts.innerRing !== false) {
    ctx.strokeStyle = alpha(color, 0.28);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, r - 7), 0, TAU);
    ctx.stroke();
  }
  if (opts.ticks !== false) {
    // four cardinal diamonds just inside the ring
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + (opts.reduced ? 0 : t * 0.14);
      const px = Math.cos(a) * (r - 1);
      const py = Math.sin(a) * (r - 1);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a + Math.PI / 4);
      ctx.fillStyle = alpha('#ffffff', 0.9);
      ctx.strokeStyle = alpha(color, 0.95);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.rect(-2.6, -2.6, 5.2, 5.2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Hover cell & selection                                              */
/* ------------------------------------------------------------------ */

function cellBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  len: number,
  lw: number,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  // top-left
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  // top-right
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  // bottom-right
  ctx.moveTo(x + w, y + h - len);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w - len, y + h);
  // bottom-left
  ctx.moveTo(x + len, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h - len);
  ctx.stroke();
}

export function drawHoverCell(
  ctx: CanvasRenderingContext2D,
  hover: HoverState | null,
  map: MapDef,
  state: GameState,
  placing: boolean,
  time: number,
  reduced: boolean,
): void {
  if (!hover || !hover.inside || placing) return;
  const cs = map.cell;
  const x = hover.cx * cs;
  const y = hover.cy * cs;
  const buildable = isBuildableCell(map, hover.cx, hover.cy) && !state.towers.some((t) => t.cellX === hover.cx && t.cellY === hover.cy);
  ctx.save();
  const pulse = reduced ? 0.7 : 0.62 + 0.22 * Math.sin(time * 3.2);
  ctx.beginPath();
  rr(ctx, x + 4, y + 4, cs - 8, cs - 8, 6);
  ctx.fillStyle = buildable ? alpha(UI.frost, 0.07) : alpha('#000000', 0.05);
  ctx.fill();
  ctx.strokeStyle = buildable ? alpha(UI.frost, 0.24 + 0.1 * pulse) : alpha('#9fb4c8', 0.14);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  cellBrackets(ctx, x + 2.5, y + 2.5, cs - 5, cs - 5, buildable ? alpha(UI.frost, 0.62 + 0.25 * pulse) : alpha('#9fb4c8', 0.3), 9, 1.8);
  ctx.restore();
}

export interface SelectionInfo {
  tower: Tower;
  range: number;
  state: GameState;
  time: number;
  reduced: boolean;
}

export function drawSelectionOverlay(ctx: CanvasRenderingContext2D, sel: SelectionInfo): void {
  const { tower, range, state, time, reduced } = sel;
  const isWard = tower.type === 'ward';
  const color = isWard ? UI.gold : UI.frost;
  drawRangeRing(ctx, tower.x, tower.y, range, time, { color, fill: isWard ? 0.06 : 0.06, width: 2.3, reduced, ticks: true });

  // covered towers get a small gold ring (ward) or the towers inside a selected non-ward's range get subtle dots
  if (isWard) {
    for (const t of state.towers) {
      if (t.id === tower.id) continue;
      const d = Math.hypot(t.x - tower.x, t.y - tower.y);
      if (d <= range + 0.01) {
        ctx.save();
        ctx.strokeStyle = alpha(UI.gold, 0.42);
        ctx.lineWidth = 1.3;
        ctx.setLineDash([4, 5]);
        ctx.lineDashOffset = -time * 10;
        ctx.beginPath();
        ctx.moveTo(tower.x, tower.y - 8);
        ctx.lineTo(t.x, t.y - 8);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = alpha(UI.gold, 0.85);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 25, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = alpha(UI.gold, 0.9);
        ctx.beginPath();
        ctx.arc(t.x, t.y - 30, 2.6, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // cell brackets around the selected tower
  const cs = 48;
  const x = tower.cellX * cs;
  const y = tower.cellY * cs;
  const pulse = reduced ? 0.8 : 0.72 + 0.24 * Math.sin(time * 3.6);
  ctx.save();
  ctx.beginPath();
  rr(ctx, x + 2.5, y + 2.5, cs - 5, cs - 5, 7);
  ctx.strokeStyle = alpha(UI.gold, 0.28 + 0.16 * pulse);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  cellBrackets(ctx, x + 1.5, y + 1.5, cs - 3, cs - 3, alpha(UI.gold, 0.78 + 0.2 * pulse), 11, 2.4);
  // pulsing base ring
  ctx.strokeStyle = alpha(UI.gold, 0.55 + 0.2 * pulse);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(tower.x, tower.y + 6, 30 + pulse * 2, 17 + pulse * 1.2, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Placement ghost                                                     */
/* ------------------------------------------------------------------ */

export interface PlacementInfo {
  state: GameState;
  map: MapDef;
  type: TowerType;
  hover: HoverState | null;
  valid: boolean;
  time: number;
  reduced: boolean;
}

export function drawPlacementOverlay(ctx: CanvasRenderingContext2D, p: PlacementInfo): void {
  const { state, map, type, hover, valid, time, reduced } = p;
  if (!hover || !hover.inside) return;
  const cs = map.cell;
  const cx = hover.cx;
  const cy = hover.cy;
  const x = (cx + 0.5) * cs;
  const y = (cy + 0.5) * cs;
  const range = baseTowerRange(type);
  const color = valid ? UI.frost : UI.invalid;
  const pulse = reduced ? 0.75 : 0.7 + 0.25 * Math.sin(time * 4.2);

  // cell highlight
  ctx.save();
  ctx.beginPath();
  rr(ctx, cx * cs + 2.5, cy * cs + 2.5, cs - 5, cs - 5, 7);
  ctx.fillStyle = valid ? alpha(UI.valid, 0.14) : alpha(UI.invalid, 0.16);
  ctx.fill();
  ctx.strokeStyle = alpha(valid ? UI.valid : UI.invalid, 0.7 + 0.25 * pulse);
  ctx.lineWidth = 1.8;
  ctx.stroke();
  cellBrackets(ctx, cx * cs + 1, cy * cs + 1, cs - 2, cs - 2, alpha(valid ? UI.valid : UI.invalid, 0.92), 12, 2.6);
  ctx.restore();

  // range ring
  drawRangeRing(ctx, x, y, range, time, {
    color: valid ? UI.frost : UI.invalid,
    fill: valid ? 0.075 : 0.05,
    width: 2.2,
    reduced,
  });

  // ghost tower, turret aiming at the pointer
  const sp = getTowerSprite(type, 1, null);
  ctx.save();
  ctx.globalAlpha = valid ? 0.82 : 0.46;
  ctx.drawImage(sp.base, x - 120, y - 120, 240, 240);
  if (sp.head && sp.headMode === 'aim') {
    const aim = Math.atan2(hover.y - (y + sp.pivot.y), hover.x - (x + sp.pivot.x));
    ctx.save();
    ctx.translate(x + sp.pivot.x, y + sp.pivot.y);
    ctx.rotate(aim);
    ctx.drawImage(sp.head, -64, -64, 128, 128);
    ctx.restore();
  } else if (sp.head) {
    ctx.drawImage(sp.head, x + sp.pivot.x - 64, y + sp.pivot.y - 64, 128, 128);
  }
  ctx.restore();

  // validity marker
  ctx.save();
  ctx.translate(x, y - 76);
  const markY = 0;
  if (valid) {
    ctx.fillStyle = alpha(UI.valid, 0.95);
    ctx.strokeStyle = 'rgba(4,10,8,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, markY, 9, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#062015';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, markY);
    ctx.lineTo(-1, markY + 3.4);
    ctx.lineTo(4.4, markY - 3.4);
    ctx.stroke();
  } else {
    ctx.fillStyle = alpha(UI.invalid, 0.96);
    ctx.strokeStyle = 'rgba(16,4,4,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, markY, 9, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#2a0808';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.6, markY - 3.6);
    ctx.lineTo(3.6, markY + 3.6);
    ctx.moveTo(3.6, markY - 3.6);
    ctx.lineTo(-3.6, markY + 3.6);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Ability aiming                                                      */
/* ------------------------------------------------------------------ */

export interface AbilityAimInfo {
  state: GameState;
  map: MapDef;
  abilityId: AbilityId;
  hover: HoverState | null;
  time: number;
  reduced: boolean;
}

export function drawAbilityOverlay(ctx: CanvasRenderingContext2D, a: AbilityAimInfo): void {
  const { state, map, abilityId, hover, time, reduced } = a;
  const def = ABILITIES[abilityId];
  if (!def) return;
  const pulse = reduced ? 0.75 : 0.68 + 0.26 * Math.sin(time * 4.6);

  if (def.target === 'self') {
    // Rally: golden rings on every tower + cursor chevrons
    ctx.save();
    for (const t of state.towers) {
      const col = '#ffcf7a';
      ctx.strokeStyle = alpha(col, 0.5 + 0.3 * pulse);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(t.x, t.y - 6, 32 + pulse * 4, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = alpha(col, 0.22);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(t.x, t.y - 6, 32 + pulse * 4, 0, TAU);
      ctx.stroke();
      // upward chevrons
      ctx.strokeStyle = alpha('#ffe6b0', 0.9);
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      for (let k = 0; k < 2; k++) {
        const cy = t.y - 58 - k * 8 - ((time * 26) % 16);
        ctx.beginPath();
        ctx.moveTo(t.x - 7, cy + 5);
        ctx.lineTo(t.x, cy - 2);
        ctx.lineTo(t.x + 7, cy + 5);
        ctx.stroke();
      }
    }
    if (hover && hover.inside) {
      ctx.strokeStyle = alpha('#ffe6b0', 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hover.x, hover.y, 9, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hover.x - 15, hover.y);
      ctx.lineTo(hover.x - 9, hover.y);
      ctx.moveTo(hover.x + 9, hover.y);
      ctx.lineTo(hover.x + 15, hover.y);
      ctx.moveTo(hover.x, hover.y - 15);
      ctx.lineTo(hover.x, hover.y - 9);
      ctx.moveTo(hover.x, hover.y + 9);
      ctx.lineTo(hover.x, hover.y + 15);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (!hover || !hover.inside) return;
  const radius = def.radius ?? 100;
  const x = clamp(hover.x, 0, map.width);
  const y = clamp(hover.y, 0, map.height);
  const color = def.color;
  const gold = abilityId === 'starfall';

  ctx.save();
  // fill
  const g = ctx.createRadialGradient(x, y, radius * 0.35, x, y, radius);
  g.addColorStop(0, alpha(color, 0.03));
  g.addColorStop(0.74, alpha(color, 0.08));
  g.addColorStop(0.96, alpha(color, 0.2));
  g.addColorStop(1, alpha(color, 0.06));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
  // halo
  ctx.strokeStyle = alpha(color, 0.2);
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.stroke();
  // rotating dashed outer ring
  ctx.strokeStyle = alpha(color, 0.95);
  ctx.lineWidth = 2.4;
  ctx.setLineDash([14, 9]);
  ctx.lineDashOffset = -time * 26;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  // inner solid ring + rune ticks
  ctx.strokeStyle = alpha(color, 0.5);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, radius - 9, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * TAU + time * 0.35;
    const r0 = radius - 22;
    const r1 = radius - 13;
    ctx.strokeStyle = alpha(gold ? '#fff0c4' : '#e8fbff', 0.82);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0);
    ctx.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1);
    ctx.stroke();
  }
  // inner rune circle
  ctx.strokeStyle = alpha(color, 0.36);
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 6]);
  ctx.lineDashOffset = time * 16;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.42, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);

  // centre reticle
  ctx.strokeStyle = alpha('#ffffff', 0.92);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 7 + pulse * 2, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * TAU + Math.PI / 4;
    ctx.moveTo(x + Math.cos(ang) * (13 + pulse * 2), y + Math.sin(ang) * (13 + pulse * 2));
    ctx.lineTo(x + Math.cos(ang) * (22 + pulse * 2), y + Math.sin(ang) * (22 + pulse * 2));
  }
  ctx.stroke();
  ctx.fillStyle = alpha(color, 0.95);
  ctx.beginPath();
  ctx.arc(x, y, 2.6, 0, TAU);
  ctx.fill();

  // starfall: falling-star motif
  if (gold) {
    for (let i = 0; i < 3; i++) {
      const ang = -Math.PI / 2 + (i - 1) * 0.5;
      const sx = x + Math.cos(ang) * radius * 0.62;
      const sy = y + Math.sin(ang) * radius * 0.62 - 14;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang + Math.PI / 2);
      ctx.fillStyle = alpha('#fff1c2', 0.9);
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(2.4, -2.4);
      ctx.lineTo(8, 0);
      ctx.lineTo(2.4, 2.4);
      ctx.lineTo(0, 8);
      ctx.lineTo(-2.4, 2.4);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-2.4, -2.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Tower level pips                                                    */
/* ------------------------------------------------------------------ */

export function drawTowerPips(ctx: CanvasRenderingContext2D, tower: Tower, time: number, reduced: boolean): void {
  const n = tower.level;
  const y = tower.y + 25;
  const gap = 7.6;
  const startX = tower.x - ((n - 1) * gap) / 2;
  ctx.save();
  for (let i = 0; i < n; i++) {
    const x = startX + i * gap;
    const isMastery = n >= 4 && i === 3;
    ctx.save();
    ctx.translate(x, y);
    if (isMastery) {
      ctx.rotate(Math.PI / 4);
    }
    ctx.fillStyle = 'rgba(4,8,14,0.85)';
    ctx.strokeStyle = 'rgba(4,8,14,0.9)';
    ctx.lineWidth = 2.6;
    if (isMastery) {
      ctx.beginPath();
      ctx.rect(-3.6, -3.6, 7.2, 7.2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tower.mastery === 'b' ? '#d8f0ff' : '#ffe3a8';
      ctx.beginPath();
      ctx.rect(-2.5, -2.5, 5, 5);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, 3.4, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe6a8';
      ctx.beginPath();
      ctx.arc(0, 0, 2.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(-0.7, -0.7, 0.9, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
  void time;
  void reduced;
}

/* ------------------------------------------------------------------ */
/* Boss spawn aura (ground layer)                                      */
/* ------------------------------------------------------------------ */

export function drawBossSpawnAura(
  ctx: CanvasRenderingContext2D,
  e: { x: number; y: number; spawnedAt: number; type: string },
  gameTime: number,
  time: number,
  color: string,
): void {
  const age = gameTime - e.spawnedAt;
  if (age < 0 || age > 2.2) return;
  const k = clamp(age / 2.2, 0, 1);
  const fade = 1 - k;
  const r = 30 + k * 80;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = alpha(color, 0.8 * fade);
  ctx.lineWidth = 4 * fade + 1;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = alpha('#ffffff', 0.6 * fade);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, TAU);
  ctx.stroke();
  // rotating rune spokes
  ctx.strokeStyle = alpha(color, 0.75 * fade);
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * TAU + time * 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * r * 0.42, Math.sin(ang) * r * 0.42);
    ctx.lineTo(Math.cos(ang) * r * 0.86, Math.sin(ang) * r * 0.86);
    ctx.stroke();
  }
  // inner glow pool
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 60);
  g.addColorStop(0, alpha(color, 0.5 * fade));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 60, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function worldToCell(map: MapDef, world: Vec2): { cx: number; cy: number } {
  return {
    cx: clamp(Math.floor(world.x / map.cell), 0, map.cols - 1),
    cy: clamp(Math.floor(world.y / map.cell), 0, map.rows - 1),
  };
}
