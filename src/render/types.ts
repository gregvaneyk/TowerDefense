/**
 * Public types for the Frostfall canvas renderer.
 */
import type { CSSProperties } from 'react';
import type {
  AbilityId,
  GameEvent,
  GameState,
  MapDef,
  Tower,
  TowerType,
  Vec2,
} from '../game/types';

export interface PlacementCheck {
  ok: boolean;
  reason?: string;
}

/**
 * Props for <GameCanvas/>. The nine required props are exactly those the lead
 * passes from App; the rest are optional engine-backed helpers.
 */
export interface GameCanvasProps {
  /** Live game state, mutated in place by the game loop (read fresh every frame). */
  state: GameState;
  /** Map being played (drives the pre-rendered static layer). */
  map: MapDef;
  /** Currently selected tower (shows its range ring + cell brackets). */
  selectedTowerId: number | null;
  /** Tower type being placed (shows ghost, validity and range preview). */
  placementType: TowerType | null;
  /** Ability being aimed (shows its radius reticle). */
  activeAbility: AbilityId | null;
  showDamageNumbers: boolean;
  reducedMotion: boolean;
  /** Left click on the battlefield. World is 1536×864 space; cell is clamped to the grid. */
  onWorldClick(world: Vec2, cell: { cx: number; cy: number }): void;
  /** Right click / context menu / cancel gesture. */
  onCancel(): void;
  /**
   * Optional engine-backed placement check (e.g. `(type, cx, cy) => canPlaceTower(state, type, cx, cy)`).
   * When omitted a local rule check is used (buildable cell, unoccupied, affordable, active phase).
   */
  checkPlacement?: (type: TowerType, cx: number, cy: number) => PlacementCheck;
  /** Optional engine-backed effective range (e.g. `(tower) => getTowerStats(state, tower).range`). */
  getEffectiveRange?: (tower: Tower) => number;
  className?: string;
  style?: CSSProperties;
  /** Accessible label for the canvas. */
  ariaLabel?: string;
}

export interface RendererStats {
  fps: number;
  frameMs: number;
  particles: number;
  rings: number;
  projectiles: number;
  texts: number;
  enemies: number;
  towers: number;
  quality: number;
  staticBuildMs: number;
  canvasWidth: number;
  canvasHeight: number;
  dpr: number;
}

export interface GameCanvasHandle {
  /** Feed engine events (from drainEvents) to the effect system. */
  pushEvents(events: GameEvent[]): void;
  getCanvas(): HTMLCanvasElement | null;
  /** Optional diagnostics for QA/perf tests. */
  getStats?(): RendererStats | undefined;
}
