/**
 * Tower sprite registry & cache.
 *
 * Each tower family has 5 visual tiers: levels 1–3 plus mastery `4a` / `4b`.
 * Every sprite is rendered once to an offscreen canvas at high resolution and
 * then blitted (and rotated/recoiled) each frame — no path work per frame.
 */
import type { MasteryId, TowerType, Vec2 } from '../game/types';
import type { FamilyArt } from './towers/types';
import {
  HEAD_SPRITE_SIZE,
  SPRITE_SCALE,
  TOWER_SPRITE_SIZE,
  type TierKey,
} from './towers/prims';
import { makeCanvas } from './geom';
import { rangerArt } from './towers/ranger';
import { mortarArt } from './towers/mortar';
import { frostArt } from './towers/frost';
import { stormArt } from './towers/storm';
import { hexArt } from './towers/hex';
import { wardArt } from './towers/ward';

export const TOWER_ARTS: Record<TowerType, FamilyArt> = {
  ranger: rangerArt,
  mortar: mortarArt,
  frost: frostArt,
  storm: stormArt,
  hex: hexArt,
  ward: wardArt,
};

export type VisualTier = '1' | '2' | '3' | '4a' | '4b';

export function visualTier(level: number, mastery: MasteryId | null): VisualTier {
  if (level >= 4) return mastery === 'b' ? '4b' : '4a';
  return (level <= 1 ? '1' : level === 2 ? '2' : '3') as VisualTier;
}

export interface TowerSpriteSet {
  key: string;
  type: TowerType;
  tier: VisualTier;
  /** Full base/structure sprite, square, centred on the footing. */
  base: HTMLCanvasElement;
  /** Rotating/swaying upper sprite (null if the family is a single sprite). */
  head: HTMLCanvasElement | null;
  headMode: 'aim' | 'sway' | 'none';
  /** Pivot of the head relative to the tower's footing (world px). */
  pivot: Vec2;
}

const cache = new Map<string, TowerSpriteSet>();

export function getTowerSprite(type: TowerType, level: number, mastery: MasteryId | null): TowerSpriteSet {
  const tier = visualTier(level, mastery);
  const key = `${type}:${tier}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const art = TOWER_ARTS[type];
  const half = TOWER_SPRITE_SIZE / 2;

  // Base layer (240 world px square, origin at footing centre).
  const bc = makeCanvas(TOWER_SPRITE_SIZE * SPRITE_SCALE, TOWER_SPRITE_SIZE * SPRITE_SCALE);
  bc.ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  bc.ctx.translate(half, half);
  bc.ctx.lineJoin = 'round';
  bc.ctx.lineCap = 'round';
  art.drawBase(bc.ctx, tier);

  // Head layer (128 world px square, origin at pivot).
  const hc = makeCanvas(HEAD_SPRITE_SIZE * SPRITE_SCALE, HEAD_SPRITE_SIZE * SPRITE_SCALE);
  hc.ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  hc.ctx.translate(HEAD_SPRITE_SIZE / 2, HEAD_SPRITE_SIZE / 2);
  hc.ctx.lineJoin = 'round';
  hc.ctx.lineCap = 'round';
  art.drawHead(hc.ctx, tier);

  const set: TowerSpriteSet = {
    key,
    type,
    tier,
    base: bc.canvas,
    head: hc.canvas,
    headMode: art.headMode,
    pivot: art.pivot[tier],
  };
  cache.set(key, set);
  return set;
}

const clueCache = new Map<string, HTMLCanvasElement>();

/**
 * A tiny blurred "glow silhouette" of a head sprite, used for additive bloom
 * behind projectiles / charge effects. Returned lazily at half resolution.
 */
export function getTowerHeadGlow(type: TowerType, level: number, mastery: MasteryId | null, color: string): HTMLCanvasElement {
  const key = `${type}:${visualTier(level, mastery)}:${color}`;
  const hit = clueCache.get(key);
  if (hit) return hit;
  const set = getTowerSprite(type, level, mastery);
  const size = 96;
  const { canvas, ctx } = makeCanvas(size, size);
  ctx.drawImage(set.head ?? set.base, 0, 0, size, size);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  clueCache.set(key, canvas);
  return canvas;
}

export { TOWER_SPRITE_SIZE, HEAD_SPRITE_SIZE };
