/** Shared structural data extracted from a map while its static art is built. */
import type { Vec2 } from '../game/types';

export interface Torch {
  x: number;
  y: number;
  /** Phase offset for flicker. */
  phase: number;
  /** brazier: iron bowl on a post; lantern: bridge post; spirit: cold gate flame; gate: bastion brazier */
  kind: 'brazier' | 'lantern' | 'spirit' | 'gate';
  scale: number;
}

export interface Bridge {
  orientation: 'h' | 'v';
  /** Centre of the water crossing in world coordinates. */
  cx: number;
  cy: number;
  /** Length across the water in world px (the water band). */
  length: number;
  /** Width of the deck including parapets. */
  width: number;
  cells: number;
}

export interface GateInfo {
  x: number;
  y: number;
  /** Direction the road is travelling as it passes the gate. */
  angle: number;
}

export interface Glint {
  x: number;
  y: number;
  phase: number;
  size: number;
}

export interface Wisp {
  x: number;
  y: number;
  phase: number;
  radius: number;
  speed: number;
}

export interface MapLayout {
  entry: GateInfo;
  exit: GateInfo;
  bridges: Bridge[];
  torches: Torch[];
  glints: Glint[];
  /** Spirit lights that drift around the spawn gate and the frozen lake. */
  wisps: Wisp[];
  /** Broad ice-sheet bbox used for fog/light accents. */
  waterBoxes: Array<{ x: number; y: number; w: number; h: number }>;
}

export function bridgeLanternPositions(b: Bridge): Vec2[] {
  const half = b.length / 2 + 12;
  const lx = b.width / 2 - 3;
  const local: Array<[number, number]> = [
    [-lx, -half + 12],
    [lx, -half + 12],
    [-lx, half - 12],
    [lx, half - 12],
  ];
  return local.map(([x, y]) =>
    b.orientation === 'v' ? { x: b.cx + x, y: b.cy + y } : { x: b.cx + y, y: b.cy - x },
  );
}
