/**
 * Frostfall renderer — public surface.
 */
export { GameCanvas, default } from './GameCanvas';
export type {
  GameCanvasHandle,
  GameCanvasProps,
  RendererStats,
  PlacementCheck,
} from './types';
export {
  computeTowerRange,
  baseTowerRange,
  defaultPlacementCheck,
} from './overlays';
export { GameRenderer, WORLD_W, WORLD_H } from './renderer';
