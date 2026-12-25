/**
 * Pre-renders the entire static battlefield for a map to an offscreen canvas
 * (terrain, road, bridges, pines, boulders, ruins, gates, baked lighting).
 *
 * The static layer is cached per map + quality bucket; the per-frame renderer
 * only blits this canvas and draws dynamic actors / effects on top.
 */
import type { Biome, MapDef, MapId, Vec2 } from '../game/types';
import { getPathCache, samplePath } from '../game/maps';
import { BIOMES } from './palette';
import { rngFor, type Rng } from './rng';
import { makeCanvas, clamp, TAU } from './geom';
import {
  bridgeLanternPositions,
  type Bridge,
  type GateInfo,
  type Glint,
  type MapLayout,
  type Torch,
  type Wisp,
} from './mapTypes';
import {
  buildRoadPath,
  paintBridge,
  paintBridgeLanterns,
  paintGround,
  paintGroundFinish,
  paintPath,
  paintWater,
  waterCells,
  type RoadPath,
} from './terrain';
import { paintDecor, paintBrazierPost } from './decor';
import { applyGrain } from './sprites';
import { hashSeed } from './rng';

export interface StaticMap {
  mapId: MapId;
  biome: Biome;
  canvas: HTMLCanvasElement;
  quality: number;
  layout: MapLayout;
  road: RoadPath;
  /** ms spent generating (diagnostics only). */
  buildMs: number;
}

const isWater = (map: MapDef, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < map.cols && y < map.rows && map.terrain[y][x] === '~';

/* ------------------------------------------------------------------ */
/* Layout detection                                                    */
/* ------------------------------------------------------------------ */

export function detectBridges(map: MapDef): Bridge[] {
  const cs = map.cell;
  type BC = { x: number; y: number; vertical: boolean };
  const cells: BC[] = [];
  for (let y = 0; y < map.rows; y++) {
    for (let x = 0; x < map.cols; x++) {
      if (map.terrain[y][x] !== '=') continue;
      const l = isWater(map, x - 1, y);
      const r = isWater(map, x + 1, y);
      const u = isWater(map, x, y - 1);
      const d = isWater(map, x, y + 1);
      if (l && r) cells.push({ x, y, vertical: true });
      else if (u && d) cells.push({ x, y, vertical: false });
    }
  }
  const groups = new Map<string, BC[]>();
  for (const c of cells) {
    const key = c.vertical ? `v:${c.x}` : `h:${c.y}`;
    const arr = groups.get(key);
    if (arr) arr.push(c);
    else groups.set(key, [c]);
  }
  const bridges: Bridge[] = [];
  for (const arr of groups.values()) {
    const vertical = arr[0].vertical;
    arr.sort((a, b) => (vertical ? a.y - b.y : a.x - b.x));
    if (vertical) {
      const x = arr[0].x;
      const y0 = arr[0].y;
      const y1 = arr[arr.length - 1].y;
      bridges.push({
        orientation: 'v',
        cx: (x + 0.5) * cs,
        cy: ((y0 + y1 + 1) / 2) * cs,
        length: (y1 - y0 + 1) * cs,
        width: 72,
        cells: arr.length,
      });
    } else {
      const y = arr[0].y;
      const x0 = arr[0].x;
      const x1 = arr[arr.length - 1].x;
      bridges.push({
        orientation: 'h',
        cx: ((x0 + x1 + 1) / 2) * cs,
        cy: (y + 0.5) * cs,
        length: (x1 - x0 + 1) * cs,
        width: 72,
        cells: arr.length,
      });
    }
  }
  bridges.sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  return bridges;
}

export function computeGates(map: MapDef): { entry: GateInfo; exit: GateInfo } {
  const s0 = samplePath(map, 20);
  const s1 = samplePath(map, Math.max(0, map.pathLength - 20));
  const entry: GateInfo = {
    x: clamp(s0.x, 8, 40),
    y: clamp(s0.y, 82, map.height - 82),
    angle: s0.angle,
  };
  const exit: GateInfo = {
    x: clamp(s1.x, map.width - 52, map.width - 10),
    y: clamp(s1.y, 82, map.height - 82),
    angle: s1.angle,
  };
  return { entry, exit };
}

function bridgeLocalToWorld(b: Bridge, lx: number, ly: number): Vec2 {
  return b.orientation === 'v' ? { x: b.cx + lx, y: b.cy + ly } : { x: b.cx + ly, y: b.cy - lx };
}

function buildLayout(map: MapDef, rng: Rng, bridges: Bridge[], gates: { entry: GateInfo; exit: GateInfo }): MapLayout {
  const W = map.width;
  const H = map.height;
  const torches: Torch[] = [];

  // Bridge lanterns (posts are painted with the bridge; torches mark flames).
  for (const b of bridges) {
    const lx = b.width / 2 - 3;
    const half = b.length / 2 + 12;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const p = bridgeLocalToWorld(b, sx * lx, sy * (half - 12) - 23.5);
        torches.push({ x: p.x, y: p.y, phase: rng.range(0, TAU), kind: 'lantern', scale: 1 });
      }
    }
    void bridgeLanternPositions;
  }

  // Path-side iron braziers.
  const roadLen = map.pathLength;
  let n = 0;
  for (let d = 118; d < roadLen - 110; d += rng.range(225, 295)) {
    const s = samplePath(map, d);
    const side = n % 2 === 0 ? 1 : -1;
    n++;
    const off = 41;
    const gx = s.x - Math.sin(s.angle) * side * off;
    const gy = s.y + Math.cos(s.angle) * side * off;
    if (gx < 58 || gx > W - 70 || gy < 46 || gy > H - 46) continue;
    const cx = Math.floor(gx / map.cell);
    const cy = Math.floor(gy / map.cell);
    const ch = map.terrain[cy]?.[cx];
    if (ch === '~' || ch === '=' || ch === undefined) continue;
    if (bridges.some((b) => Math.abs(gy - b.cy) < b.length / 2 + 22 && Math.abs(gx - b.cx) < b.width / 2 + 20)) continue;
    const scale = rng.range(0.88, 1.08);
    torches.push({ x: gx, y: gy - 29 * scale, phase: rng.range(0, TAU), kind: 'brazier', scale });
  }

  // Ice glints on frozen water.
  const wc = waterCells(map);
  const glints: Glint[] = [];
  for (let i = 0; i < 26 && wc.length; i++) {
    const c = rng.pick(wc);
    glints.push({
      x: (c.x + rng.range(0.15, 0.85)) * map.cell,
      y: (c.y + rng.range(0.15, 0.85)) * map.cell,
      phase: rng.range(0, TAU),
      size: rng.range(4, 11),
    });
  }

  // Wandering spirit lights: near the breach and over the water.
  const wisps: Wisp[] = [];
  for (let i = 0; i < 7; i++) {
    wisps.push({
      x: gates.entry.x + rng.range(18, 110),
      y: gates.entry.y + rng.range(-40, 40),
      phase: rng.range(0, TAU),
      radius: rng.range(8, 22),
      speed: rng.range(0.3, 0.75),
    });
  }
  for (let i = 0; i < 8 && wc.length; i++) {
    const c = rng.pick(wc);
    wisps.push({
      x: (c.x + 0.5) * map.cell + rng.range(-12, 12),
      y: (c.y + 0.5) * map.cell + rng.range(-12, 12),
      phase: rng.range(0, TAU),
      radius: rng.range(10, 26),
      speed: rng.range(0.25, 0.6),
    });
  }

  // Water row runs (for mist bloom placement).
  const waterBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
  for (let y = 0; y < map.rows; y++) {
    let x = 0;
    while (x < map.cols) {
      if (map.terrain[y][x] === '~') {
        let x1 = x;
        while (x1 + 1 < map.cols && map.terrain[y][x1 + 1] === '~') x1++;
        waterBoxes.push({ x: x * map.cell, y: y * map.cell, w: (x1 - x + 1) * map.cell, h: map.cell });
        x = x1 + 1;
      } else x++;
    }
  }

  return { entry: gates.entry, exit: gates.exit, bridges, torches, glints, wisps, waterBoxes };
}

/* ------------------------------------------------------------------ */
/* Static map builder                                                  */
/* ------------------------------------------------------------------ */

export function buildStaticMap(map: MapDef, quality: number): StaticMap {
  const t0 = performance.now();
  const pal = BIOMES[map.biome];
  const rng = rngFor('frostfall-map-art', map.id, 3);
  const W = map.width;
  const H = map.height;
  const q = Math.max(1, Math.min(2.5, quality));
  const { canvas, ctx } = makeCanvas(W * q, H * q);
  ctx.scale(q, q);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const gates = computeGates(map);
  const bridges = detectBridges(map);
  const layout = buildLayout(map, rng, bridges, gates);
  const road = buildRoadPath(map);

  // 1. Ground, frozen water, the old road, bridges.
  paintGround(ctx, map, pal, rng);
  paintWater(ctx, map, pal, rng);
  paintPath(ctx, map, pal, rng, bridges, road);
  for (const b of bridges) {
    paintBridge(ctx, b, pal, rng);
    paintBridgeLanterns(ctx, b, pal);
  }

  // 2. Forests, boulders, ruins, gates.
  const decor = paintDecor(ctx, map, pal, rng, map.accent, gates.entry, gates.exit);
  const gateTorches = decor.torches;

  // 3. Brazier posts for the road-side torches + gates.
  for (const t of layout.torches) {
    if (t.kind === 'brazier') paintBrazierPost(ctx, t, pal);
  }
  // Gate posts were painted inside the gate art; merge their torches.
  const torches: Torch[] = [...layout.torches, ...gateTorches];

  // 4. Baked light + grain.
  paintGroundFinish(ctx, map, pal);
  applyGrain(ctx, hashSeed('grain', map.id), W, H, 0.09);

  const finalLayout: MapLayout = { ...layout, torches };
  return {
    mapId: map.id,
    biome: map.biome,
    canvas,
    quality: q,
    layout: finalLayout,
    road,
    buildMs: performance.now() - t0,
  };
}

/**
 * Small cache that keeps the current map + quality bucket. Re-creates the
 * static layer when the map changes or the device scale bucket changes.
 */
export class StaticLayer {
  private current: StaticMap | null = null;

  get(map: MapDef, quality: number): StaticMap {
    const q = Math.max(1, Math.min(2.5, Math.round(quality * 4) / 4));
    if (this.current && this.current.mapId === map.id && this.current.quality === q) return this.current;
    this.current = buildStaticMap(map, q);
    return this.current;
  }

  invalidate(): void {
    this.current = null;
  }
}

export { getPathCache };
