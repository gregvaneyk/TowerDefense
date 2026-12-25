/**
 * Static terrain art: snow field, frozen water, the old cobbled road and its
 * stone bridges. Everything is painted once into the pre-rendered map layer.
 */
import type { MapDef, Vec2 } from '../game/types';
import { getPathCache, getPathPolyline } from '../game/maps';
import { alpha, BIOMES, mixHex, type BiomePalette } from './palette';
import type { Rng } from './rng';
import type { Bridge } from './mapTypes';
import {
  clamp,
  fillEllipse,
  linearGrad,
  makeCanvas,
  polygon,
  radialGrad,
  rr,
  TAU,
} from './geom';
import { hashSeed } from './rng';

/* ------------------------------------------------------------------ */
/* Shared soft-blob helper                                             */
/* ------------------------------------------------------------------ */

export function softBlob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  a: number,
  rot = 0,
  inner = 0.0,
): void {
  if (a <= 0.001) return;
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  ctx.scale(1, Math.max(0.05, ry / Math.max(0.01, rx)));
  const g = ctx.createRadialGradient(0, 0, Math.max(0, inner * rx), 0, 0, rx);
  g.addColorStop(0, alpha(color, a));
  g.addColorStop(0.5, alpha(color, a * 0.62));
  g.addColorStop(0.82, alpha(color, a * 0.2));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** A small irregular speck of colour (pebble, snowcrumb, leaf). */
export function speck(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  rot = 0,
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.2, rx), Math.max(0.2, ry), rot, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

/* ------------------------------------------------------------------ */
/* Ground                                                              */
/* ------------------------------------------------------------------ */

export function paintGround(ctx: CanvasRenderingContext2D, map: MapDef, pal: BiomePalette, rng: Rng): void {
  const W = map.width;
  const H = map.height;

  // Deep night field with a cold bloom toward the top-left (moon-side).
  const base = linearGrad(ctx, W * 0.18, 0, W * 0.72, H, [
    [0, pal.groundTop],
    [0.42, pal.groundMid],
    [1, pal.groundBottom],
  ]);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // Large painterly colour fields: moonlit snow shelves and shadowed hollows.
  for (let i = 0; i < 22; i++) {
    const x = rng.range(-80, W + 80);
    const y = rng.range(-60, H + 60);
    const rx = rng.range(150, 430);
    const ry = rng.range(70, 190);
    const light = rng.chance(0.56);
    softBlob(
      ctx,
      x,
      y,
      rx,
      ry,
      light ? pal.snowMid : pal.snowShadow,
      light ? rng.range(0.1, 0.24) : rng.range(0.16, 0.34),
      rng.range(-0.5, 0.5),
    );
  }
  // Cool tinted highlights drifting through the field.
  for (let i = 0; i < 10; i++) {
    softBlob(
      ctx,
      rng.range(0, W),
      rng.range(0, H * 0.7),
      rng.range(180, 380),
      rng.range(60, 130),
      pal.aurora[1],
      rng.range(0.035, 0.07),
      rng.range(-0.4, 0.4),
    );
  }
  // Warm hope-light bleeding in from the bastion side (bottom-right).
  softBlob(ctx, W * 0.92, H * 0.86, 520, 320, pal.warm, 0.09);
  softBlob(ctx, W * 0.12, H * 0.14, 420, 200, pal.aurora[1], 0.1);

  // Exposed earth / frozen rock shelves under the snow.
  for (let i = 0; i < 13; i++) {
    const cx = rng.range(40, W - 40);
    const cy = rng.range(40, H - 40);
    const rx = rng.range(26, 76);
    const ry = rng.range(12, 30);
    const rot = rng.range(-0.7, 0.7);
    softBlob(ctx, cx + 3, cy + 4, rx * 1.15, ry * 1.2, pal.snowShadow, 0.42, rot);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    const n = 11;
    const pts: number[] = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      const rr2 = 1 + (rng.next() * 2 - 1) * 0.22;
      pts.push(Math.cos(a) * rx * rr2, Math.sin(a) * ry * rr2);
    }
    polygon(ctx, pts);
    ctx.fillStyle = alpha(pal.earth, 0.78);
    ctx.fill();
    ctx.strokeStyle = alpha(pal.snowMid, 0.4);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // snow dusting on the windward lip
    ctx.beginPath();
    ctx.ellipse(-rx * 0.2, -ry * 0.45, rx * 0.62, ry * 0.32, 0, 0, TAU);
    ctx.fillStyle = alpha(pal.snowLight, 0.28);
    ctx.fill();
    ctx.restore();
  }

  // Wind-combed snow drifts: long soft strokes sweeping across the field.
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 150; i++) {
    const x = rng.range(-40, W + 40);
    const y = rng.range(0, H);
    const len = rng.range(40, 220);
    const rise = rng.range(-24, 14);
    const light = rng.chance(0.62);
    const col = light ? pal.snowHi : pal.snowShadow;
    ctx.strokeStyle = alpha(col, light ? rng.range(0.035, 0.1) : rng.range(0.05, 0.14));
    ctx.lineWidth = rng.range(1.2, 4);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + len * 0.3, y + rise * 0.5 - 6, x + len * 0.65, y + rise * 0.6 + 6, x + len, y + rise);
    ctx.stroke();
  }
  ctx.restore();

  // Soft hummocks & snow pillows (light on the upper-left, shadow beneath).
  for (let i = 0; i < 64; i++) {
    const x = rng.range(20, W - 20);
    const y = rng.range(20, H - 20);
    const r = rng.range(14, 46);
    softBlob(ctx, x + r * 0.25, y + r * 0.28, r * 1.15, r * 0.55, pal.snowShadow, 0.36, 0.1);
    softBlob(ctx, x, y, r, r * 0.52, pal.snowLight, 0.3, -0.12);
    softBlob(ctx, x - r * 0.22, y - r * 0.14, r * 0.55, r * 0.25, pal.snowHi, 0.34, -0.12);
  }

  // Crystalline sparkles and grit embedded in the snow.
  for (let i = 0; i < 240; i++) {
    const x = rng.range(0, W);
    const y = rng.range(0, H);
    if (rng.chance(0.55)) {
      speck(ctx, x, y, rng.range(0.6, 1.8), rng.range(0.4, 1), alpha(pal.snowHi, rng.range(0.2, 0.55)), rng.angle());
    } else {
      speck(ctx, x, y, rng.range(1.2, 3.2), rng.range(0.7, 1.6), alpha(pal.snowShadow, rng.range(0.25, 0.55)), rng.angle());
    }
  }
  // A handful of larger buried stones.
  for (let i = 0; i < 34; i++) {
    const x = rng.range(30, W - 30);
    const y = rng.range(30, H - 30);
    const r = rng.range(4, 10);
    fillEllipse(ctx, x + 2, y + 3, r * 1.05, r * 0.62, alpha(pal.snowShadow, 0.6), 0.2);
    fillEllipse(ctx, x, y, r, r * 0.58, alpha(pal.rockMid, 0.8), 0.2);
    fillEllipse(ctx, x - r * 0.2, y - r * 0.18, r * 0.66, r * 0.32, alpha(pal.rockLight, 0.65), 0.2);
    fillEllipse(ctx, x - r * 0.15, y - r * 0.32, r * 0.72, r * 0.26, alpha(pal.snowHi, 0.75), 0.1);
  }

  // Faint northern moonlight pooling in from above.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const moon = ctx.createRadialGradient(W * 0.68, -120, 40, W * 0.68, -120, 720);
  moon.addColorStop(0, alpha(pal.aurora[1], 0.26));
  moon.addColorStop(0.45, alpha(pal.aurora[1], 0.1));
  moon.addColorStop(1, alpha(pal.aurora[1], 0));
  ctx.fillStyle = moon;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Frozen water                                                        */
/* ------------------------------------------------------------------ */

export function waterCells(map: MapDef): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < map.rows; y++) {
    for (let x = 0; x < map.cols; x++) {
      if (map.terrain[y][x] === '~') out.push({ x, y });
    }
  }
  return out;
}

const isWaterCell = (map: MapDef, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < map.cols && y < map.rows && map.terrain[y][x] === '~';

export function paintWater(ctx: CanvasRenderingContext2D, map: MapDef, pal: BiomePalette, rng: Rng): void {
  const cells = waterCells(map);
  if (!cells.length) return;
  const cs = map.cell;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of cells) {
    minX = Math.min(minX, c.x * cs);
    maxX = Math.max(maxX, (c.x + 1) * cs);
    minY = Math.min(minY, c.y * cs);
    maxY = Math.max(maxY, (c.y + 1) * cs);
  }

  // Shore bank: a wide dirty-snow fringe following the water's outer edge.
  ctx.save();
  ctx.lineCap = 'round';
  for (const c of cells) {
    const x = c.x * cs;
    const y = c.y * cs;
    const edges: Array<[number, number, number, number, number, number]> = [];
    if (!isWaterCell(map, c.x, c.y - 1)) edges.push([x, y + 1, x + cs, y + 1, 0, -1]);
    if (!isWaterCell(map, c.x, c.y + 1)) edges.push([x, y + cs - 1, x + cs, y + cs - 1, 0, 1]);
    if (!isWaterCell(map, c.x - 1, c.y)) edges.push([x + 1, y, x + 1, y + cs, -1, 0]);
    if (!isWaterCell(map, c.x + 1, c.y)) edges.push([x + cs - 1, y, x + cs - 1, y + cs, 1, 0]);
    for (const [x0, y0, x1, y1, nx, ny] of edges) {
      // shadow under the bank lip, on the land side
      ctx.strokeStyle = alpha(pal.snowShadow, 0.6);
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(x0 + nx * 6, y0 + ny * 6);
      ctx.lineTo(x1 + nx * 6, y1 + ny * 6);
      ctx.stroke();
      // snow bank
      ctx.strokeStyle = alpha(pal.snowLight, 0.92);
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(x0 + nx * 3, y0 + ny * 3);
      ctx.lineTo(x1 + nx * 3, y1 + ny * 3);
      ctx.stroke();
      ctx.strokeStyle = alpha(pal.snowHi, 0.7);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x0 + nx * 1.5, y0 + ny * 1.5);
      ctx.lineTo(x1 + nx * 1.5, y1 + ny * 1.5);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Lake ice: everything clipped to the union of water cells.
  ctx.save();
  ctx.beginPath();
  for (const c of cells) {
    rr(ctx, c.x * cs - 0.5, c.y * cs - 0.5, cs + 1, cs + 1, 13);
  }
  ctx.clip();

  // Deep water base, lighter toward the top-left.
  const base = linearGrad(ctx, minX, minY, maxX, maxY, [
    [0, mixHex(pal.iceMid, pal.iceLight, 0.28)],
    [0.45, pal.iceDark],
    [1, pal.iceDeep],
  ]);
  ctx.fillStyle = base;
  ctx.fillRect(minX - 20, minY - 20, maxX - minX + 40, maxY - minY + 40);

  // Soft per-cell tonal patches for a painterly sheet of ice.
  for (const c of cells) {
    const cx = (c.x + 0.5) * cs;
    const cy = (c.y + 0.5) * cs;
    softBlob(ctx, cx + rng.range(-14, 14), cy + rng.range(-10, 10), rng.range(26, 52), rng.range(16, 30), rng.chance(0.55) ? pal.iceLight : pal.iceDeep, rng.range(0.14, 0.36), rng.range(-0.5, 0.5));
  }

  // Broad reflected sheen bands sweeping diagonally across the ice.
  ctx.save();
  ctx.translate((minX + maxX) / 2, (minY + maxY) / 2);
  ctx.rotate(-0.42);
  const span = Math.max(maxX - minX, maxY - minY);
  for (let i = 0; i < 10; i++) {
    const off = rng.range(-span * 0.7, span * 0.7);
    const bw = rng.range(8, 42);
    const x0 = -span;
    const len = span * 2;
    const g = ctx.createLinearGradient(x0, 0, x0 + len, 0);
    g.addColorStop(0, alpha(pal.iceHi, 0));
    g.addColorStop(rng.range(0.2, 0.5), alpha(pal.iceHi, rng.range(0.06, 0.16)));
    g.addColorStop(0.82, alpha(pal.iceHi, rng.range(0.01, 0.06)));
    g.addColorStop(1, alpha(pal.iceHi, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x0, off, len, bw);
  }
  ctx.restore();

  // Reflections of the moon / aurora: cold blooms on the ice.
  softBlob(ctx, minX + (maxX - minX) * 0.3, minY + (maxY - minY) * 0.4, 170, 44, pal.iceHi, 0.2);
  softBlob(ctx, maxX - 130, maxY - 30, 150, 36, pal.aurora[1], 0.14);
  softBlob(ctx, minX + 120, maxY - 20, 120, 30, pal.aurora[0], 0.1);

  // Cracks: branching fractures catching the light.
  const drawCrack = (sx: number, sy: number, len: number, startAngle: number, depth: number): void => {
    ctx.beginPath();
    let x = sx;
    let y = sy;
    let a = startAngle;
    ctx.moveTo(x, y);
    const segs = Math.max(2, Math.round(len / 9));
    for (let s = 0; s < segs; s++) {
      a += rng.range(-0.6, 0.6);
      const l = rng.range(5, 13);
      x += Math.cos(a) * l;
      y += Math.sin(a) * l;
      ctx.lineTo(x, y);
      if (depth > 0 && rng.chance(0.28)) {
        drawCrack(x, y, len * 0.38, a + rng.range(-1, 1), depth - 1);
      }
    }
    ctx.strokeStyle = alpha(pal.iceHi, rng.range(0.3, 0.62));
    ctx.lineWidth = rng.range(0.8, 1.7);
    ctx.stroke();
    // faint dark echo to give the crack depth
    ctx.strokeStyle = alpha(pal.iceDeep, 0.45);
    ctx.lineWidth = 2.4;
    ctx.globalAlpha = 0.35;
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  for (const c of cells) {
    if (rng.chance(0.82)) {
      const cx = (c.x + rng.range(0.2, 0.8)) * cs;
      const cy = (c.y + rng.range(0.2, 0.8)) * cs;
      drawCrack(cx, cy, rng.range(26, 64), rng.angle(), 1);
      if (rng.chance(0.45)) drawCrack(cx + rng.range(-12, 12), cy + rng.range(-10, 10), rng.range(16, 34), rng.angle(), 0);
    }
  }
  // Pressure ridges: short bright fissures along the shore line.
  for (let i = 0; i < Math.ceil(cells.length / 2); i++) {
    const c = rng.pick(cells);
    const cx = (c.x + rng.range(0.1, 0.9)) * cs;
    const cy = (c.y + rng.range(0.1, 0.9)) * cs;
    const a = rng.range(-0.9, 0.9);
    const l = rng.range(6, 20);
    ctx.strokeStyle = alpha(pal.iceHi, rng.range(0.4, 0.75));
    ctx.lineWidth = rng.range(1, 2.2);
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * l, cy - Math.sin(a) * l);
    ctx.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l);
    ctx.stroke();
  }
  // Frozen bubbles.
  for (let i = 0; i < 26; i++) {
    const c = rng.pick(cells);
    const x = (c.x + rng.range(0.15, 0.85)) * cs;
    const y = (c.y + rng.range(0.15, 0.85)) * cs;
    const r = rng.range(1.2, 3.6);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.strokeStyle = alpha(pal.iceHi, rng.range(0.25, 0.55));
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.32, 0, TAU);
    ctx.fillStyle = alpha(pal.iceHi, 0.55);
    ctx.fill();
  }

  // Snow drifted onto the leeward (bottom / right) edges of the ice.
  for (const c of cells) {
    const x = c.x * cs;
    const y = c.y * cs;
    if (!isWaterCell(map, c.x, c.y - 1) && rng.chance(0.85)) {
      softBlob(ctx, x + cs * rng.range(0.2, 0.8), y + 5, rng.range(18, 34), rng.range(6, 12), pal.snowHi, rng.range(0.3, 0.6));
    }
    if (!isWaterCell(map, c.x, c.y + 1) && rng.chance(0.85)) {
      softBlob(ctx, x + cs * rng.range(0.2, 0.8), y + cs - 4, rng.range(20, 36), rng.range(7, 13), pal.snowLight, rng.range(0.25, 0.52));
    }
    if (!isWaterCell(map, c.x - 1, c.y) && rng.chance(0.8)) {
      softBlob(ctx, x + 4, y + cs * rng.range(0.2, 0.8), rng.range(8, 12), rng.range(16, 28), pal.snowHi, rng.range(0.28, 0.5));
    }
    if (!isWaterCell(map, c.x + 1, c.y) && rng.chance(0.8)) {
      softBlob(ctx, x + cs - 4, y + cs * rng.range(0.2, 0.8), rng.range(8, 12), rng.range(16, 28), pal.snowLight, rng.range(0.24, 0.45));
    }
  }

  ctx.restore(); // clip

  // Bright fresh-ice rim along the water's edge.
  ctx.save();
  ctx.lineCap = 'round';
  for (const c of cells) {
    const x = c.x * cs;
    const y = c.y * cs;
    const rim: Array<[number, number, number, number]> = [];
    if (!isWaterCell(map, c.x, c.y - 1)) rim.push([x + 4, y + 2, x + cs - 4, y + 2]);
    if (!isWaterCell(map, c.x, c.y + 1)) rim.push([x + 4, y + cs - 2, x + cs - 4, y + cs - 2]);
    if (!isWaterCell(map, c.x - 1, c.y)) rim.push([x + 2, y + 4, x + 2, y + cs - 4]);
    if (!isWaterCell(map, c.x + 1, c.y)) rim.push([x + cs - 2, y + 4, x + cs - 2, y + cs - 4]);
    for (const [x0, y0, x1, y1] of rim) {
      ctx.strokeStyle = alpha(pal.iceHi, 0.55);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.strokeStyle = alpha(pal.iceLight, 0.4);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Frozen reeds and ice shards along the bank.
  const shore: Array<{ x: number; y: number; nx: number; ny: number }> = [];
  for (const c of cells) {
    const x = c.x * cs;
    const y = c.y * cs;
    if (!isWaterCell(map, c.x, c.y - 1)) shore.push({ x: x + cs * rng.range(0.15, 0.85), y: y - 1, nx: 0, ny: -1 });
    if (!isWaterCell(map, c.x, c.y + 1)) shore.push({ x: x + cs * rng.range(0.15, 0.85), y: y + cs + 1, nx: 0, ny: 1 });
    if (!isWaterCell(map, c.x - 1, c.y)) shore.push({ x: x - 1, y: y + cs * rng.range(0.15, 0.85), nx: -1, ny: 0 });
    if (!isWaterCell(map, c.x + 1, c.y)) shore.push({ x: x + cs + 1, y: y + cs * rng.range(0.15, 0.85), nx: 1, ny: 0 });
  }
  for (const s of shore) {
    if (!rng.chance(0.22)) continue;
    // a little tuft of frozen reeds
    const baseX = s.x + s.nx * rng.range(2, 6);
    const baseY = s.y + s.ny * rng.range(2, 6);
    for (let i = 0; i < rng.int(3, 6); i++) {
      const lean = rng.range(-7, 7);
      const len = rng.range(9, 20);
      ctx.strokeStyle = alpha(pal.pineMid, 0.85);
      ctx.lineWidth = rng.range(1, 1.8);
      ctx.beginPath();
      ctx.moveTo(baseX + rng.range(-4, 4), baseY + rng.range(-2, 2));
      ctx.quadraticCurveTo(baseX + lean * 0.4, baseY - len * 0.55, baseX + lean, baseY - len);
      ctx.stroke();
      speck(ctx, baseX + lean, baseY - len, 1.6, 3, alpha(pal.snowHi, 0.85), lean * 0.02);
    }
  }
  // Embedded ice chunks at the bank.
  for (const s of shore) {
    if (!rng.chance(0.3)) continue;
    const x = s.x - s.nx * rng.range(4, 14);
    const y = s.y - s.ny * rng.range(4, 14);
    const r = rng.range(3, 8);
    const pts: number[] = [];
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU;
      const rk = r * rng.range(0.6, 1.15);
      pts.push(x + Math.cos(a) * rk, y + Math.sin(a) * rk * 0.72);
    }
    polygon(ctx, pts);
    ctx.fillStyle = alpha(pal.iceLight, 0.82);
    ctx.fill();
    ctx.strokeStyle = alpha(pal.iceHi, 0.8);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    softBlob(ctx, x - r * 0.3, y - r * 0.3, r * 0.5, r * 0.3, pal.snowHi, 0.65);
  }
}

/* ------------------------------------------------------------------ */
/* The old road                                                        */
/* ------------------------------------------------------------------ */

export interface RoadPath {
  path: Path2D;
  points: Vec2[];
  length: number;
}

export function buildRoadPath(map: MapDef): RoadPath {
  const cache = getPathCache(map);
  const points = getPathPolyline(map);
  const path = new Path2D();
  if (points.length) {
    path.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) path.lineTo(points[i].x, points[i].y);
  }
  return { path, points, length: cache.length };
}

function sampleRoad(map: MapDef, d: number): { x: number; y: number; angle: number } {
  const cache = getPathCache(map);
  const step = 2;
  const f = clamp(d / step, 0, cache.points.length - 1);
  const i = Math.min(cache.points.length - 1, Math.floor(f));
  const j = Math.min(cache.points.length - 1, i + 1);
  const t = f - i;
  const a = cache.points[i];
  const b = cache.points[j];
  let da = cache.angles[j] - cache.angles[i];
  while (da > Math.PI) da -= TAU;
  while (da < -Math.PI) da += TAU;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: cache.angles[i] + da * t };
}

export function pointOnBridge(bridge: Bridge, x: number, y: number, pad = 6): boolean {
  const halfW = bridge.width / 2 + pad;
  const halfL = bridge.length / 2 + pad + 12;
  if (bridge.orientation === 'v') return Math.abs(x - bridge.cx) < halfW && Math.abs(y - bridge.cy) < halfL;
  return Math.abs(y - bridge.cy) < halfW && Math.abs(x - bridge.cx) < halfL;
}

export function paintPath(
  ctx: CanvasRenderingContext2D,
  map: MapDef,
  pal: BiomePalette,
  rng: Rng,
  bridges: Bridge[],
  road: RoadPath,
): void {
  const W = map.width;
  const H = map.height;
  const { path } = road;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. The road's raised shadow bed (down-right, matching the light).
  ctx.save();
  ctx.translate(2.5, 5);
  ctx.strokeStyle = 'rgba(2,5,12,0.62)';
  ctx.lineWidth = 82;
  ctx.stroke(path);
  ctx.restore();

  // 2. Deep snow shoulder framing the road.
  ctx.strokeStyle = alpha(pal.snowShadow, 0.72);
  ctx.lineWidth = 76;
  ctx.stroke(path);
  // 3. Snow berm — shaded underside, then bright moonlit top.
  ctx.strokeStyle = pal.roadEdge;
  ctx.lineWidth = 68;
  ctx.stroke(path);
  ctx.save();
  ctx.translate(1.5, 3);
  ctx.strokeStyle = alpha(pal.snowShadow, 0.55);
  ctx.lineWidth = 64;
  ctx.stroke(path);
  ctx.restore();
  ctx.save();
  ctx.translate(-1.2, -2.2);
  ctx.strokeStyle = alpha(pal.snowHi, 0.92);
  ctx.lineWidth = 57;
  ctx.stroke(path);
  ctx.restore();
  // 4. Road cut: dark inner rim, then the frozen paving.
  ctx.strokeStyle = alpha(pal.roadDeep, 0.95);
  ctx.lineWidth = 54;
  ctx.stroke(path);
  ctx.strokeStyle = pal.roadDark;
  ctx.lineWidth = 48;
  ctx.stroke(path);
  const roadGrad = linearGrad(ctx, 0, 0, W, H, [
    [0, mixHex(pal.roadMid, pal.roadLight, 0.35)],
    [0.5, pal.roadMid],
    [1, pal.roadDark],
  ]);
  ctx.strokeStyle = roadGrad;
  ctx.lineWidth = 42;
  ctx.stroke(path);
  ctx.strokeStyle = alpha(pal.roadLight, 0.24);
  ctx.lineWidth = 26;
  ctx.stroke(path);

  // 5. Cobblestones — laid stone by stone along the road, alternating joints.
  const stoneCols = [pal.roadStoneA, pal.roadStoneB, pal.roadStoneC, pal.roadStoneD];
  const step = 15;
  const lanes = [-16, 0, 16];
  for (let d = 8; d < road.length - 8; d += step) {
    const s = sampleRoad(map, d);
    const cos = Math.cos(s.angle);
    const sin = Math.sin(s.angle);
    for (let l = 0; l < lanes.length; l++) {
      const off = lanes[l] + (Math.floor(d / step) % 2 === 0 ? 0 : (l === 1 ? 7 : -4)) + rng.range(-1.4, 1.4);
      const along = rng.range(-2.2, 2.2);
      const px = s.x - sin * off + cos * along;
      const py = s.y + cos * off + sin * along;
      if (bridges.some((b) => pointOnBridge(b, px, py, 4))) continue;
      const sw = rng.range(9.5, 13.5);
      const sh = rng.range(8.5, 11.5);
      const col = rng.pick(stoneCols);
      const rot = s.angle + rng.range(-0.12, 0.12);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.beginPath();
      rr(ctx, -sw / 2, -sh / 2, sw, sh, 3);
      ctx.fillStyle = col;
      ctx.fill();
      // dark joint
      ctx.strokeStyle = alpha(pal.roadDeep, 0.55);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // worn top sheen
      ctx.beginPath();
      ctx.ellipse(-sw * 0.1, -sh * 0.2, sw * 0.3, sh * 0.22, 0, 0, TAU);
      ctx.fillStyle = alpha(pal.roadLight, rng.range(0.14, 0.32));
      ctx.fill();
      if (rng.chance(0.16)) {
        ctx.beginPath();
        ctx.ellipse(-sw * 0.18, -sh * 0.28, sw * 0.32, sh * 0.2, 0, 0, TAU);
        ctx.fillStyle = alpha(pal.snowHi, rng.range(0.35, 0.65));
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 6. Snow encroaching over the road's edges, melted patches and ice sheen.
  for (let d = 6; d < road.length - 6; d += 24) {
    const s = sampleRoad(map, d);
    const cos = Math.cos(s.angle);
    const sin = Math.sin(s.angle);
    for (const side of [-1, 1]) {
      if (rng.chance(0.68)) {
        const off = side * rng.range(21, 28);
        const x = s.x - sin * off + rng.range(-6, 6);
        const y = s.y + cos * off + rng.range(-5, 5);
        if (bridges.some((b) => pointOnBridge(b, x, y, 0))) continue;
        const rx = rng.range(6, 14);
        const ry = rng.range(3, 6.5);
        softBlob(ctx, x, y, rx, ry, pal.snowLight, rng.range(0.5, 0.85), rng.range(-0.4, 0.4));
        if (rng.chance(0.45)) softBlob(ctx, x - 1, y - 1, rx * 0.6, ry * 0.55, pal.snowHi, 0.8, 0);
      }
    }
  }
  for (let d = 40; d < road.length - 40; d += rng.range(130, 260)) {
    const s = sampleRoad(map, d);
    if (bridges.some((b) => pointOnBridge(b, s.x, s.y, 16))) continue;
    const rx = rng.range(9, 17);
    const ry = rng.range(5, 8.5);
    ctx.save();
    ctx.translate(s.x + rng.range(-6, 6), s.y + rng.range(-4, 4));
    ctx.rotate(s.angle + rng.range(-0.3, 0.3));
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.fillStyle = alpha(pal.iceLight, 0.22);
    ctx.fill();
    ctx.strokeStyle = alpha(pal.iceHi, 0.3);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-rx * 0.25, -ry * 0.25, rx * 0.5, ry * 0.3, 0, 0, TAU);
    ctx.fillStyle = alpha(pal.iceHi, 0.26);
    ctx.fill();
    ctx.restore();
  }
  // A few old cart-wheel marks pressed into the snow at the verges.
  for (let d = 70; d < road.length - 70; d += 190) {
    const s = sampleRoad(map, d);
    const cos = Math.cos(s.angle);
    const sin = Math.sin(s.angle);
    for (const side of [-1, 1]) {
      const x = s.x - sin * side * 18;
      const y = s.y + cos * side * 18;
      if (bridges.some((b) => pointOnBridge(b, x, y, 10))) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(s.angle);
      ctx.strokeStyle = alpha(pal.roadDeep, 0.35);
      ctx.lineWidth = 1.4;
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(k * 7 - 10, -1.5);
        ctx.lineTo(k * 7 + 2, -1.5);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Bridges                                                             */
/* ------------------------------------------------------------------ */

/**
 * Draw one stone bridge across the frozen water. Local space: the crossing
 * runs along local Y; rotate for horizontal bridges.
 */
export function paintBridge(ctx: CanvasRenderingContext2D, bridge: Bridge, pal: BiomePalette, rng: Rng): void {
  const Wd = bridge.width; // total deck width incl. parapets (72)
  const halfW = Wd / 2;
  const halfL = bridge.length / 2 + 12;

  ctx.save();
  ctx.translate(bridge.cx, bridge.cy);
  if (bridge.orientation === 'h') ctx.rotate(Math.PI / 2);
  ctx.lineJoin = 'round';

  // Shadow cast on the ice, down-right.
  ctx.save();
  ctx.translate(6, 9);
  ctx.fillStyle = 'rgba(2,5,12,0.55)';
  ctx.beginPath();
  rr(ctx, -halfW - 2, -halfL, Wd + 4, halfL * 2, 8);
  ctx.fill();
  ctx.restore();

  // Stone abutments at each end (heavy blocks that sit on the banks).
  for (const sy of [-1, 1]) {
    const y = sy * (halfL - 16);
    ctx.fillStyle = pal.wallDark;
    ctx.beginPath();
    rr(ctx, -halfW - 6, y - 12, Wd + 12, 26, 5);
    ctx.fill();
    ctx.fillStyle = pal.wallMid;
    ctx.beginPath();
    rr(ctx, -halfW - 4, y - 12, Wd + 8, 12, 4);
    ctx.fill();
    ctx.fillStyle = alpha(pal.snowHi, 0.8);
    ctx.beginPath();
    rr(ctx, -halfW - 2, y - 13, Wd + 4, 6, 3);
    ctx.fill();
  }

  // Main deck: dark under-structure then the paved surface.
  ctx.fillStyle = pal.wallDark;
  ctx.beginPath();
  rr(ctx, -halfW, -halfL, Wd, halfL * 2, 7);
  ctx.fill();

  const deckGrad = ctx.createLinearGradient(-halfW, 0, halfW, 0);
  deckGrad.addColorStop(0, mixHex(pal.wallMid, pal.wallHi, 0.35));
  deckGrad.addColorStop(0.45, pal.wallMid);
  deckGrad.addColorStop(1, pal.wallDark);
  ctx.fillStyle = deckGrad;
  ctx.beginPath();
  rr(ctx, -halfW + 7, -halfL + 2, Wd - 14, halfL * 2 - 4, 4);
  ctx.fill();

  // Deck flagstones (across the span).
  const innerW = Wd - 14;
  for (let y = -halfL + 4; y < halfL - 8; y += 14) {
    const cols = 3;
    const cw = innerW / cols;
    for (let c = 0; c < cols; c++) {
      const inset = rng.range(0.6, 1.8);
      const x = -innerW / 2 + c * cw + inset;
      const w = cw - inset * 2;
      const h = 11.5 - rng.range(0, 1.6);
      ctx.beginPath();
      rr(ctx, x, y + rng.range(-0.6, 0.6), w, h, 2.4);
      ctx.fillStyle = rng.pick([pal.wallMid, mixHex(pal.wallMid, pal.wallHi, 0.3), mixHex(pal.wallMid, pal.wallDark, 0.35)]);
      ctx.fill();
      ctx.strokeStyle = alpha(pal.roadDeep, 0.5);
      ctx.lineWidth = 1;
      ctx.stroke();
      // subtle top highlight
      ctx.beginPath();
      ctx.ellipse(x + w * 0.45, y + h * 0.25, w * 0.3, h * 0.2, 0, 0, TAU);
      ctx.fillStyle = alpha(pal.wallHi, rng.range(0.1, 0.28));
      ctx.fill();
    }
  }

  // Snow drifted onto the deck edges and in patches.
  for (let y = -halfL + 8; y < halfL - 8; y += 16) {
    for (const sx of [-1, 1]) {
      if (rng.chance(0.72)) {
        softBlob(ctx, sx * (innerW / 2 - rng.range(2, 7)), y + rng.range(-4, 4), rng.range(5, 9), rng.range(7, 12), pal.snowLight, rng.range(0.55, 0.85));
        softBlob(ctx, sx * (innerW / 2 - rng.range(3, 7)), y + rng.range(-5, 2), rng.range(3, 5), rng.range(5, 8), pal.snowHi, 0.8);
      }
    }
    if (rng.chance(0.2)) softBlob(ctx, rng.range(-8, 8), y, rng.range(5, 10), rng.range(4, 8), pal.snowHi, 0.35);
  }

  // Parapets: raised stone rails down both sides.
  for (const sx of [-1, 1]) {
    const px = sx * halfW;
    // side face (shadowed)
    ctx.fillStyle = pal.wallDark;
    ctx.beginPath();
    rr(ctx, sx === -1 ? px - 1 : px - 7, -halfL + 3, 8, halfL * 2 - 6, 3);
    ctx.fill();
    // top rail
    const railGrad = ctx.createLinearGradient(px - 7 * sx, 0, px - 7 * sx + 7 * sx, 0);
    railGrad.addColorStop(0, pal.wallHi);
    railGrad.addColorStop(1, pal.wallMid);
    ctx.fillStyle = railGrad;
    ctx.beginPath();
    rr(ctx, sx === -1 ? px - 7 : px - 2, -halfL + 3, 9, halfL * 2 - 6, 3);
    ctx.fill();
    // cap stone joints
    ctx.strokeStyle = alpha(pal.roadDeep, 0.5);
    ctx.lineWidth = 1;
    for (let y = -halfL + 18; y < halfL - 8; y += 22) {
      ctx.beginPath();
      ctx.moveTo(px - 7, y);
      ctx.lineTo(px + 2, y);
      ctx.stroke();
    }
    // snow resting on the parapet
    for (let y = -halfL + 8; y < halfL - 10; y += 15) {
      if (rng.chance(0.8)) {
        softBlob(ctx, px - 2.5 * sx + rng.range(-2, 2), y + rng.range(-3, 3), rng.range(3, 5), rng.range(5, 8), pal.snowHi, rng.range(0.6, 0.9));
      }
    }
    // end bollards
    for (const sy of [-1, 1]) {
      const by = sy * (halfL - 13);
      ctx.fillStyle = pal.wallDark;
      ctx.beginPath();
      ctx.ellipse(px - 2.5 * sx, by + 2, 8, 6.5, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = pal.wallMid;
      ctx.beginPath();
      ctx.ellipse(px - 2.5 * sx, by - 1, 6.5, 5.5, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = alpha(pal.snowHi, 0.9);
      ctx.beginPath();
      ctx.ellipse(px - 3 * sx, by - 3, 5, 3.2, 0, 0, TAU);
      ctx.fill();
    }
  }

  // A carved sigil in the middle of the span (frozen inlay).
  {
    const runeCol = alpha(pal.accent, 0.75);
    ctx.save();
    ctx.translate(0, 0);
    ctx.strokeStyle = runeCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 3, Math.sin(a) * 3);
      ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
      ctx.stroke();
    }
    softBlob(ctx, 0, 0, 24, 24, pal.accent, 0.16);
    ctx.restore();
  }

  ctx.restore();
}

/** Four lantern posts per bridge (2 at each end). */
export function paintBridgeLanterns(ctx: CanvasRenderingContext2D, bridge: Bridge, pal: BiomePalette): void {
  ctx.save();
  ctx.translate(bridge.cx, bridge.cy);
  if (bridge.orientation === 'h') ctx.rotate(Math.PI / 2);
  const half = bridge.length / 2 + 12;
  const lx = bridge.width / 2 - 3;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const x = sx * lx;
      const y = sy * (half - 12);
      // Post
      ctx.fillStyle = 'rgba(2,5,12,0.5)';
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 3, 7, 4, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = pal.wallDark;
      ctx.beginPath();
      rr(ctx, x - 2.5, y - 18, 5, 20, 2);
      ctx.fill();
      ctx.fillStyle = pal.wallHi;
      ctx.beginPath();
      rr(ctx, x - 2.5, y - 18, 2.2, 20, 1);
      ctx.fill();
      // Lantern cage (flame is animated at runtime)
      ctx.fillStyle = '#1a1410';
      ctx.beginPath();
      rr(ctx, x - 5, y - 30, 10, 13, 2.5);
      ctx.fill();
      ctx.strokeStyle = pal.warm;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = alpha(pal.warm, 0.95);
      ctx.beginPath();
      ctx.ellipse(x, y - 23.5, 2.8, 4.2, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff0c2';
      ctx.beginPath();
      ctx.ellipse(x, y - 23, 1.2, 2.2, 0, 0, TAU);
      ctx.fill();
      // cap + snow
      ctx.fillStyle = '#2a2520';
      ctx.beginPath();
      ctx.moveTo(x - 6.5, y - 29);
      ctx.lineTo(x, y - 35);
      ctx.lineTo(x + 6.5, y - 29);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = alpha(pal.snowHi, 0.9);
      ctx.beginPath();
      ctx.ellipse(x - 0.8, y - 31.5, 4.4, 2.2, -0.15, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Final atmospheric pass baked into the static layer: grain + edge light. */
export function paintGroundFinish(ctx: CanvasRenderingContext2D, map: MapDef, pal: BiomePalette): void {
  // Vignette-ish darkening toward the very edges of the map.
  const W = map.width;
  const H = map.height;
  const edge = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.66);
  edge.addColorStop(0, alpha(pal.vignette, 0));
  edge.addColorStop(0.72, alpha(pal.vignette, 0.1));
  edge.addColorStop(1, alpha(pal.vignette, 0.58));
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, W, H);
  // The moon is behind the top edge: a soft silver haze.
  const haze = ctx.createLinearGradient(0, 0, 0, 230);
  haze.addColorStop(0, alpha(pal.aurora[1], 0.12));
  haze.addColorStop(0.5, alpha(pal.aurora[1], 0.03));
  haze.addColorStop(1, alpha(pal.aurora[1], 0));
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, W, 230);
}

export { hashSeed };
