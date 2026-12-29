import type { MapDef, MapId, Vec2 } from './types';

export const MAP_COLS = 32;
export const MAP_ROWS = 18;
export const MAP_CELL = 48;
export const MAP_WIDTH = MAP_COLS * MAP_CELL;
export const MAP_HEIGHT = MAP_ROWS * MAP_CELL;

export const MAP_ORDER: MapId[] = ['frostgate', 'sundered', 'hollowcrown', 'drownedabbey', 'cinderforge', 'rivensky'];

type TerrainChar = '.' | '=' | 'F' | 'R' | '# ' | '~';

interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  ch: string;
}

interface MapSeed {
  id: MapId;
  numeral: string;
  name: string;
  subtitle: string;
  description: string;
  biome: MapDef['biome'];
  pathCells: [number, number][];
  obstacles: Obstacle[];
  hpMult: number;
  speedMult: number;
  gold: number;
  lives: number;
  difficultyLabel: string;
  accent: string;
  unlockAfter: MapId | null;
}

/** Convert a grid cell (can be outside the board for entry/exit stubs) to world coords. */
export function cellCenter(cx: number, cy: number, cell = MAP_CELL): Vec2 {
  return { x: (cx + 0.5) * cell, y: (cy + 0.5) * cell };
}

function buildTerrain(pathCells: [number, number][], obstacles: Obstacle[]): string[] {
  const grid: string[][] = Array.from({ length: MAP_ROWS }, () => Array.from({ length: MAP_COLS }, () => '.'));

  for (let i = 0; i < pathCells.length - 1; i++) {
    const [x1, y1] = pathCells[i];
    const [x2, y2] = pathCells[i + 1];
    const dx = Math.sign(x2 - x1);
    const dy = Math.sign(y2 - y1);
    let x = x1;
    let y = y1;
    for (let guard = 0; guard < 200; guard++) {
      if (x >= 0 && x < MAP_COLS && y >= 0 && y < MAP_ROWS) grid[y][x] = '=';
      if (x === x2 && y === y2) break;
      if (x !== x2) x += dx;
      if (y !== y2) y += dy;
    }
  }

  for (const ob of obstacles) {
    for (let y = Math.max(0, ob.y); y < Math.min(MAP_ROWS, ob.y + ob.h); y++) {
      for (let x = Math.max(0, ob.x); x < Math.min(MAP_COLS, ob.x + ob.w); x++) {
        if (grid[y][x] === '=') continue;
        grid[y][x] = ob.ch;
      }
    }
  }
  return grid.map((row) => row.join(''));
}

const SMOOTH_STEP = 2;
const CORNER_RADIUS = 42;

export interface PathCache {
  points: Vec2[];
  angles: number[];
  length: number;
}

const pathCache = new Map<string, PathCache>();

/** Smooth (rounded-corner) polyline sampled every 2px, with arc-length parameterisation. */
export function getPathCache(map: MapDef): PathCache {
  const cached = pathCache.get(map.id);
  if (cached) return cached;

  const raw = map.path;
  const dense: Vec2[] = [];
  const push = (p: Vec2) => {
    const last = dense[dense.length - 1];
    if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 0.01) dense.push(p);
  };

  push(raw[0]);
  for (let i = 1; i < raw.length - 1; i++) {
    const prev = raw[i - 1];
    const corner = raw[i];
    const next = raw[i + 1];
    const inLen = Math.hypot(corner.x - prev.x, corner.y - prev.y);
    const outLen = Math.hypot(next.x - corner.x, next.y - corner.y);
    const r = Math.min(CORNER_RADIUS, inLen * 0.42, outLen * 0.42);
    const inN = { x: (corner.x - prev.x) / inLen, y: (corner.y - prev.y) / inLen };
    const outN = { x: (next.x - corner.x) / outLen, y: (next.y - corner.y) / outLen };
    const pIn = { x: corner.x - inN.x * r, y: corner.y - inN.y * r };
    const pOut = { x: corner.x + outN.x * r, y: corner.y + outN.y * r };
    // Approximate the quadratic curve with a line from the previous point to pIn
    // (already represented by dense samples), then the curve.
    const steps = 14;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const a = (1 - t) * (1 - t);
      const b = 2 * (1 - t) * t;
      const c = t * t;
      push({ x: a * pIn.x + b * corner.x + c * pOut.x, y: a * pIn.y + b * corner.y + c * pOut.y });
    }
  }
  push(raw[raw.length - 1]);

  // Resample at an even arc-length step.
  const points: Vec2[] = [];
  let carry = 0;
  let acc = 0;
  let target = 0;
  for (let i = 0; i < dense.length - 1; i++) {
    const a = dense[i];
    const b = dense[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen === 0) continue;
    while (acc + segLen >= target && target <= acc + segLen + 0.0001) {
      const t = Math.min(1, Math.max(0, (target - acc) / segLen));
      points.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      target += SMOOTH_STEP;
    }
    acc += segLen;
  }
  const end = raw[raw.length - 1];
  const last = points[points.length - 1];
  if (!last || Math.hypot(last.x - end.x, last.y - end.y) > 0.01) points.push(end);

  const angles: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    angles.push(Math.atan2(b.y - a.y, b.x - a.x));
  }
  const cache: PathCache = {
    points,
    angles,
    length: Math.max(0, (points.length - 1) * SMOOTH_STEP),
  };
  pathCache.set(map.id, cache);
  return cache;
}

export interface PathSample {
  x: number;
  y: number;
  angle: number;
}

/** Position and tangent angle at a given distance along the rounded path. */
export function samplePath(map: MapDef, distance: number): PathSample {
  const cache = getPathCache(map);
  const clamped = Math.max(0, Math.min(cache.length, distance));
  const f = clamped / SMOOTH_STEP;
  const i = Math.min(cache.points.length - 1, Math.floor(f));
  const j = Math.min(cache.points.length - 1, i + 1);
  const t = Math.min(1, f - i);
  const a = cache.points[i];
  const b = cache.points[j];

  // Interpolate angle via tangent vectors to avoid 2π wrap artefacts.
  const a1 = cache.angles[i];
  const a2 = cache.angles[j];
  let da = a2 - a1;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: a1 + da * t };
}

/** Dense rounded polyline for drawing the path. */
export function getPathPolyline(map: MapDef): Vec2[] {
  return getPathCache(map).points;
}

/** Point on the path plus a perpendicular lane offset. */
export function positionOnPath(map: MapDef, distance: number, laneOffset = 0): PathSample {
  const s = samplePath(map, distance);
  return {
    x: s.x - Math.sin(s.angle) * laneOffset,
    y: s.y + Math.cos(s.angle) * laneOffset,
    angle: s.angle,
  };
}

export function pointToCell(map: MapDef, x: number, y: number): { cx: number; cy: number } {
  return {
    cx: Math.max(0, Math.min(map.cols - 1, Math.floor(x / map.cell))),
    cy: Math.max(0, Math.min(map.rows - 1, Math.floor(y / map.cell))),
  };
}

export function isCellInside(map: MapDef, cx: number, cy: number): boolean {
  return cx >= 0 && cx < map.cols && cy >= 0 && cy < map.rows;
}

export function terrainAt(map: MapDef, cx: number, cy: number): string {
  if (!isCellInside(map, cx, cy)) return '#';
  return map.terrain[cy]?.[cx] ?? '#';
}

export function isBuildableCell(map: MapDef, cx: number, cy: number): boolean {
  return isCellInside(map, cx, cy) && map.terrain[cy][cx] === '.';
}

function makeMap(seed: MapSeed): MapDef {
  const path: Vec2[] = seed.pathCells.map(([cx, cy]) => cellCenter(cx, cy));
  const terrain = buildTerrain(seed.pathCells, seed.obstacles);
  const map: MapDef = {
    id: seed.id,
    numeral: seed.numeral,
    name: seed.name,
    subtitle: seed.subtitle,
    description: seed.description,
    biome: seed.biome,
    cols: MAP_COLS,
    rows: MAP_ROWS,
    cell: MAP_CELL,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    terrain,
    path,
    pathLength: 0,
    start: path[0],
    exit: path[path.length - 1],
    hpMult: seed.hpMult,
    speedMult: seed.speedMult,
    gold: seed.gold,
    lives: seed.lives,
    difficultyLabel: seed.difficultyLabel,
    accent: seed.accent,
    unlockAfter: seed.unlockAfter,
  };
  map.pathLength = getPathCache(map).length;
  return map;
}

const seeds: MapSeed[] = [
  {
    id: 'frostgate',
    numeral: 'I',
    name: 'Frostgate Pass',
    subtitle: 'Where the first snow falls',
    description:
      'The old mountain road bends through pine and frozen stone. Generous ground for your first watch — and a long, winding road for the dead.',
    biome: 'glacier',
    pathCells: [
      [-1, 8],
      [6, 8],
      [6, 3],
      [13, 3],
      [13, 13],
      [20, 13],
      [20, 5],
      [26, 5],
      [26, 14],
      [32, 14],
    ],
    obstacles: [
      { x: 0, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 8, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 15, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 22, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 28, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 0, y: 10, w: 3, h: 3, ch: 'F' },
      { x: 8, y: 10, w: 3, h: 2, ch: 'F' },
      { x: 16, y: 6, w: 3, h: 3, ch: 'F' },
      { x: 9, y: 6, w: 2, h: 2, ch: 'R' },
      { x: 22, y: 9, w: 2, h: 3, ch: 'R' },
      { x: 28, y: 8, w: 3, h: 3, ch: 'R' },
      { x: 0, y: 15, w: 8, h: 3, ch: '~' },
      { x: 10, y: 16, w: 8, h: 2, ch: 'F' },
      { x: 19, y: 16, w: 6, h: 2, ch: 'F' },
      { x: 28, y: 16, w: 4, h: 2, ch: 'R' },
    ],
    hpMult: 1,
    speedMult: 1,
    gold: 330,
    lives: 20,
    difficultyLabel: 'Introductory',
    accent: '#7dd3fc',
    unlockAfter: null,
  },
  {
    id: 'sundered',
    numeral: 'II',
    name: 'The Sundered Reach',
    subtitle: 'Cross the river of lost names',
    description:
      'A frozen river splits the battlefield into three crossings. Long bends reward clever placement, but the dead come harder and faster here.',
    biome: 'twilight',
    pathCells: [
      [-1, 3],
      [4, 3],
      [4, 9],
      [10, 9],
      [10, 4],
      [17, 4],
      [17, 12],
      [24, 12],
      [24, 6],
      [29, 6],
      [29, 15],
      [32, 15],
    ],
    obstacles: [
      { x: 0, y: 0, w: 3, h: 2, ch: 'F' },
      { x: 6, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 12, y: 0, w: 5, h: 2, ch: 'F' },
      { x: 19, y: 0, w: 3, h: 2, ch: 'F' },
      { x: 24, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 29, y: 0, w: 3, h: 2, ch: 'R' },
      { x: 0, y: 10, w: 32, h: 2, ch: '~' },
      { x: 6, y: 6, w: 2, h: 2, ch: 'R' },
      { x: 13, y: 6, w: 2, h: 2, ch: 'F' },
      { x: 20, y: 8, w: 2, h: 2, ch: 'F' },
      { x: 0, y: 15, w: 5, h: 3, ch: '~' },
      { x: 6, y: 16, w: 6, h: 2, ch: 'F' },
      { x: 14, y: 16, w: 8, h: 2, ch: 'F' },
      { x: 25, y: 16, w: 4, h: 2, ch: 'R' },
    ],
    hpMult: 1.12,
    speedMult: 1.03,
    gold: 320,
    lives: 20,
    difficultyLabel: 'Tactical',
    accent: '#c4b5fd',
    unlockAfter: 'frostgate',
  },
  {
    id: 'hollowcrown',
    numeral: 'III',
    name: 'The Hollow Crown',
    subtitle: 'Where the last light kneels',
    description:
      'The seat of the Hollow King. A short, brutal road, dark woods on every side, and the full weight of the long night. Bring your finest watch.',
    biome: 'eclipse',
    pathCells: [
      [-1, 4],
      [5, 4],
      [5, 13],
      [11, 13],
      [11, 5],
      [16, 5],
      [16, 10],
      [21, 10],
      [21, 3],
      [26, 3],
      [26, 14],
      [32, 14],
    ],
    obstacles: [
      { x: 0, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 6, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 12, y: 0, w: 3, h: 2, ch: 'F' },
      { x: 17, y: 0, w: 3, h: 2, ch: 'F' },
      { x: 28, y: 0, w: 4, h: 2, ch: 'R' },
      { x: 7, y: 7, w: 3, h: 3, ch: 'F' },
      { x: 13, y: 8, w: 2, h: 2, ch: 'R' },
      { x: 17, y: 12, w: 2, h: 2, ch: 'R' },
      { x: 22, y: 6, w: 3, h: 2, ch: 'F' },
      { x: 28, y: 9, w: 3, h: 2, ch: 'R' },
      { x: 0, y: 15, w: 8, h: 3, ch: '~' },
      { x: 10, y: 16, w: 8, h: 2, ch: 'F' },
      { x: 19, y: 16, w: 5, h: 2, ch: 'R' },
      { x: 27, y: 16, w: 4, h: 2, ch: '~' },
    ],
    hpMult: 1.24,
    speedMult: 1.06,
    gold: 310,
    lives: 18,
    difficultyLabel: 'Relentless',
    accent: '#f0abfc',
    unlockAfter: 'sundered',
  },
  {
    id: 'drownedabbey',
    numeral: 'IV',
    name: 'The Drowned Abbey',
    subtitle: 'Where the bells still answer',
    description:
      'An abbey swallowed by the tide, its bells still ringing for the dead. Stone causeways cross black water in a long cloister maze — and something beneath the nave is listening.',
    biome: 'drowned',
    pathCells: [
      [-1, 4],
      [5, 4],
      [5, 10],
      [10, 10],
      [10, 5],
      [15, 5],
      [15, 14],
      [21, 14],
      [21, 7],
      [26, 7],
      [26, 12],
      [32, 12],
    ],
    obstacles: [
      { x: 0, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 7, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 12, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 19, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 25, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 7, y: 4, w: 2, h: 2, ch: 'R' },
      { x: 26, y: 3, w: 3, h: 2, ch: 'R' },
      { x: 15, y: 1, w: 2, h: 2, ch: 'R' },
      { x: 22, y: 12, w: 2, h: 2, ch: 'R' },
      { x: 29, y: 15, w: 3, h: 2, ch: 'R' },
      { x: 16, y: 11, w: 2, h: 2, ch: 'R' },
      { x: 0, y: 6, w: 4, h: 4, ch: '~' },
      { x: 4, y: 7, w: 1, h: 2, ch: '~' },
      { x: 0, y: 10, w: 4, h: 2, ch: '~' },
      { x: 6, y: 7, w: 2, h: 2, ch: '~' },
      { x: 11, y: 8, w: 4, h: 5, ch: '~' },
      { x: 16, y: 8, w: 2, h: 5, ch: '~' },
      { x: 18, y: 2, w: 3, h: 3, ch: '~' },
      { x: 20, y: 8, w: 1, h: 4, ch: '~' },
      { x: 22, y: 6, w: 4, h: 1, ch: '~' },
      { x: 22, y: 8, w: 4, h: 4, ch: '~' },
      { x: 27, y: 8, w: 2, h: 3, ch: '~' },
      { x: 0, y: 15, w: 14, h: 3, ch: '~' },
      { x: 0, y: 14, w: 4, h: 1, ch: '~' },
      { x: 10, y: 12, w: 3, h: 2, ch: '~' },
      { x: 5, y: 12, w: 4, h: 2, ch: 'F' },
      { x: 23, y: 16, w: 5, h: 2, ch: 'F' },
    ],
    hpMult: 1.26,
    speedMult: 1.02,
    gold: 360,
    lives: 20,
    difficultyLabel: 'Harrowing',
    accent: '#7fe3cf',
    unlockAfter: 'hollowcrown',
  },
  {
    id: 'cinderforge',
    numeral: 'V',
    name: 'Cinderforge',
    subtitle: "Where the legion's steel is born",
    description:
      "The furnaces that armed the Hollow King's legions never went cold. Slag channels cut the foundry floor into islands of black stone; the dead march harder here, forged in ash and iron.",
    biome: 'ember',
    pathCells: [
      [-1, 12],
      [4, 12],
      [4, 4],
      [10, 4],
      [10, 14],
      [16, 14],
      [16, 6],
      [22, 6],
      [22, 15],
      [27, 15],
      [27, 8],
      [32, 8],
    ],
    obstacles: [
      { x: 0, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 11, y: 0, w: 4, h: 2, ch: 'R' },
      { x: 17, y: 0, w: 3, h: 2, ch: 'F' },
      { x: 23, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 28, y: 0, w: 4, h: 2, ch: 'R' },
      { x: 6, y: 3, w: 2, h: 1, ch: '~' },
      { x: 6, y: 5, w: 2, h: 1, ch: '~' },
      { x: 11, y: 8, w: 5, h: 4, ch: '~' },
      { x: 17, y: 8, w: 5, h: 4, ch: '~' },
      { x: 18, y: 5, w: 2, h: 1, ch: '~' },
      { x: 18, y: 7, w: 2, h: 1, ch: '~' },
      { x: 23, y: 9, w: 2, h: 3, ch: '~' },
      { x: 25, y: 10, w: 2, h: 5, ch: '~' },
      { x: 28, y: 10, w: 2, h: 5, ch: '~' },
      { x: 0, y: 13, w: 3, h: 2, ch: '~' },
      { x: 0, y: 15, w: 9, h: 3, ch: '~' },
      { x: 5, y: 7, w: 3, h: 3, ch: '~' },
      { x: 28, y: 3, w: 4, h: 2, ch: '~' },
      { x: 11, y: 2, w: 2, h: 2, ch: 'R' },
      { x: 23, y: 3, w: 3, h: 2, ch: 'R' },
      { x: 16, y: 2, w: 3, h: 2, ch: 'R' },
      { x: 23, y: 13, w: 2, h: 2, ch: 'R' },
      { x: 28, y: 15, w: 4, h: 2, ch: 'R' },
      { x: 11, y: 12, w: 3, h: 2, ch: 'F' },
    ],
    hpMult: 1.25,
    speedMult: 1.04,
    gold: 400,
    lives: 26,
    difficultyLabel: 'Merciless',
    accent: '#ffad78',
    unlockAfter: 'drownedabbey',
  },
  {
    id: 'rivensky',
    numeral: 'VI',
    name: 'The Riven Sky',
    subtitle: 'Where the first oath was sworn',
    description:
      'Above the storm, where the first oath bound the north to the dark, the last seal hangs broken. A long road crosses three star-pools and a central chasm — the fewest refuges, the coldest sky, and the night’s final answer.',
    biome: 'astral',
    pathCells: [
      [-1, 9],
      [4, 9],
      [4, 2],
      [10, 2],
      [10, 15],
      [16, 15],
      [16, 5],
      [22, 5],
      [22, 13],
      [27, 13],
      [27, 3],
      [32, 3],
    ],
    obstacles: [
      { x: 0, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 6, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 12, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 18, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 23, y: 0, w: 4, h: 2, ch: 'F' },
      { x: 28, y: 0, w: 4, h: 2, ch: 'R' },
      { x: 5, y: 4, w: 5, h: 5, ch: '~' },
      { x: 11, y: 4, w: 2, h: 3, ch: '~' },
      { x: 12, y: 8, w: 4, h: 4, ch: '~' },
      { x: 17, y: 8, w: 2, h: 4, ch: '~' },
      { x: 23, y: 7, w: 4, h: 4, ch: '~' },
      { x: 20, y: 8, w: 2, h: 3, ch: '~' },
      { x: 28, y: 7, w: 2, h: 4, ch: '~' },
      { x: 29, y: 4, w: 3, h: 3, ch: '~' },
      { x: 0, y: 16, w: 9, h: 2, ch: '~' },
      { x: 0, y: 15, w: 3, h: 1, ch: '~' },
      { x: 0, y: 11, w: 3, h: 3, ch: 'F' },
      { x: 12, y: 12, w: 3, h: 2, ch: 'R' },
      { x: 23, y: 2, w: 3, h: 2, ch: 'R' },
      { x: 23, y: 14, w: 3, h: 2, ch: 'F' },
      { x: 18, y: 13, w: 3, h: 2, ch: 'R' },
      { x: 29, y: 13, w: 3, h: 2, ch: 'F' },
      { x: 1, y: 5, w: 2, h: 2, ch: 'F' },
      { x: 6, y: 10, w: 3, h: 2, ch: 'R' },
      { x: 14, y: 6, w: 1, h: 2, ch: 'R' },
      { x: 24, y: 11, w: 2, h: 2, ch: 'R' },
    ],
    hpMult: 1.33,
    speedMult: 1.06,
    gold: 430,
    lives: 32,
    difficultyLabel: 'Mythic',
    accent: '#a9b8ff',
    unlockAfter: 'cinderforge',
  },];

export const MAPS: Record<MapId, MapDef> = Object.fromEntries(
  seeds.map((seed) => [seed.id, makeMap(seed)]),
) as Record<MapId, MapDef>;

/** Preview path in 0..1 normalised coordinates, for menu miniatures. */
export function getPathPreview(mapId: MapId): string {
  const map = MAPS[mapId];
  const pts = getPathPolyline(map);
  const step = Math.max(1, Math.floor(pts.length / 90));
  const out: string[] = [];
  for (let i = 0; i < pts.length; i += step) {
    const p = pts[i];
    out.push(`${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  }
  const end = pts[pts.length - 1];
  out.push(`L${end.x.toFixed(1)},${end.y.toFixed(1)}`);
  return out.join(' ');
}
