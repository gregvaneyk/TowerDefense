import type { Vec2 } from '../../game/types';
import type { TierKey } from './prims';

export interface FamilyArt {
  /** Head pivot (offset from base centre in world px) for each visual tier. */
  pivot: Record<'1' | '2' | '3' | '4a' | '4b', Vec2>;
  headMode: 'aim' | 'sway' | 'none';
  /** Draws the static structure; origin is the centre of the footing. */
  drawBase(ctx: CanvasRenderingContext2D, tier: TierKey): void;
  /** Draws the rotating/swaying upper part; origin is the pivot. */
  drawHead(ctx: CanvasRenderingContext2D, tier: TierKey): void;
}
