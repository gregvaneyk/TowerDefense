/**
 * Shared primitives for the hand-drawn tower sprites.
 *
 * Two coordinate spaces are used:
 *  - BASE sprites (240×240 world units): origin = centre of the tower's footing.
 *  - HEAD sprites (128×128 world units): origin = the turret's rotation pivot.
 * Anything drawn at negative Y rises "up" on screen (3/4 top-down view).
 */
import { alpha, mixHex } from '../palette';
import { fillEllipse, fillPoly, linearGrad, polygon, radialGrad, rr, sparkle, TAU } from '../geom';
import { softBlob } from '../terrain';

export type TierKey = '1' | '2' | '3' | '4a' | '4b';

export const TOWER_SPRITE_SIZE = 240;
export const HEAD_SPRITE_SIZE = 128;
export const SPRITE_SCALE = 2.15;

/** Neutral moonlit masonry & snow, shared by every family. */
export const ST = {
  hi: '#bccddd',
  mid: '#6e8297',
  dark: '#304155',
  deep: '#131e2c',
  snowHi: '#f3fbff',
  snowLight: '#c6e0f0',
  snowMid: '#8fb0c8',
  gold: '#f4c56a',
  goldHi: '#ffe9b4',
  goldDeep: '#8f6427',
  woodHi: '#a47e59',
  woodMid: '#6f4f38',
  woodDark: '#3d2c21',
  woodDeep: '#1f1610',
  ironHi: '#9aa7ba',
  ironMid: '#586475',
  ironDark: '#2a323f',
  ironDeep: '#141920',
  ember: '#ff9a62',
  emberHot: '#ffe0a6',
} as const;

export function levelOf(tier: TierKey): 1 | 2 | 3 | 4 {
  if (tier === '4a' || tier === '4b') return 4;
  return Number(tier) as 1 | 2 | 3;
}

export function isMastery(tier: TierKey): tier is '4a' | '4b' {
  return tier === '4a' || tier === '4b';
}

/* ------------------------------------------------------------------ */
/* Footing                                                             */
/* ------------------------------------------------------------------ */

/**
 * Snow-dusted circular stone dais. `inlay` adds a glowing engraved ring and
 * tick runes around the rim.
 */
export function plinth(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  y: number,
  opts: { inlay?: string; snow?: number; tint?: [string, string, string]; rim?: string } = {},
): void {
  const snow = opts.snow ?? 1;
  const [hi, mid, dark] = opts.tint ?? [ST.hi, ST.mid, ST.dark];
  softBlob(ctx, 3, y + 5, rx * 1.55, ry * 1.5, '#02050c', 0.66);
  // masonry skirt
  fillEllipse(ctx, 0, y + 3.4, rx + 1.8, ry + 1.8, ST.deep);
  fillEllipse(ctx, 0, y + 1.1, rx + 0.8, ry + 0.8, dark);
  // top face
  fillEllipse(
    ctx,
    0,
    y - 0.8,
    rx,
    ry,
    linearGrad(ctx, -rx * 0.8, y - ry, rx * 0.9, y + ry * 1.2, [
      [0, hi],
      [0.42, mid],
      [1, dark],
    ]),
  );
  // bevel highlight (upper-left arc)
  ctx.beginPath();
  ctx.ellipse(0, y - 0.8, rx - 2, ry - 2, 0, Math.PI * 0.98, Math.PI * 1.74);
  ctx.strokeStyle = 'rgba(236,247,255,0.62)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // block seams around the skirt
  ctx.strokeStyle = 'rgba(6,11,18,0.42)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.16;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * rx * 0.9, y + 2 + Math.sin(a) * ry * 0.9);
    ctx.lineTo(Math.cos(a) * (rx + 1.6), y + 2.6 + Math.sin(a) * (ry + 1.4));
    ctx.stroke();
  }
  // recessed inner floor
  fillEllipse(ctx, 0, y - 0.8, rx * 0.74, ry * 0.68, 'rgba(8,15,24,0.5)');
  fillEllipse(ctx, 0, y - 1.3, rx * 0.69, ry * 0.6, 'rgba(58,76,95,0.55)');
  if (opts.inlay) {
    ctx.save();
    ctx.strokeStyle = alpha(opts.inlay, 0.74);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, y - 0.8, rx * 0.84, ry * 0.8, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = alpha(opts.inlay, 0.38);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, y - 0.8, rx * 0.74, ry * 0.68, 0, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const c = Math.cos(a);
      const s = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(c * rx * 0.78, y - 0.8 + s * ry * 0.72);
      ctx.lineTo(c * rx * 0.9, y - 0.8 + s * ry * 0.86);
      ctx.stroke();
    }
    softBlob(ctx, 0, y - 1, rx * 0.95, ry * 0.95, opts.inlay, 0.18);
    ctx.restore();
  }
  if (snow > 0) {
    softBlob(ctx, -rx * 0.62, y - ry * 0.46, rx * 0.48, ry * 0.52, ST.snowHi, 0.92 * snow);
    softBlob(ctx, rx * 0.64, y + ry * 0.16, rx * 0.4, ry * 0.42, ST.snowLight, 0.82 * snow);
    softBlob(ctx, rx * 0.1, y + ry * 0.86, rx * 0.46, ry * 0.32, '#d8effb', 0.72 * snow);
    softBlob(ctx, -rx * 0.32, y + ry * 0.74, rx * 0.3, ry * 0.3, '#b9d6e8', 0.62 * snow);
  }
  if (opts.rim) {
    ctx.beginPath();
    ctx.ellipse(0, y - 0.8, rx - 3.6, ry - 3.4, 0, 0, TAU);
    ctx.strokeStyle = alpha(opts.rim, 0.7);
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

/** A short cylindrical stone drum (base of a small round tower). */
export function stoneDrum(
  ctx: CanvasRenderingContext2D,
  yBase: number,
  yTop: number,
  rx: number,
  opts: { inlay?: string; courses?: number } = {},
): void {
  const depth = rx * 0.5;
  softBlob(ctx, 4, yBase + depth * 0.6, rx * 1.55, depth * 1.4, '#02050c', 0.62);
  // curved wall
  ctx.beginPath();
  ctx.moveTo(-rx, yTop);
  ctx.bezierCurveTo(-rx, yBase + depth * 0.4, -rx * 0.62, yBase + depth, 0, yBase + depth);
  ctx.bezierCurveTo(rx * 0.62, yBase + depth, rx, yBase + depth * 0.4, rx, yTop);
  ctx.closePath();
  ctx.fillStyle = linearGrad(ctx, -rx, 0, rx, 0, [
    [0, '#b6c7d8'],
    [0.3, '#7f93a8'],
    [0.72, '#44586d'],
    [1, '#1b2837'],
  ]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,14,22,0.7)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  // block courses
  const courses = opts.courses ?? 3;
  ctx.save();
  ctx.strokeStyle = 'rgba(8,14,22,0.42)';
  ctx.lineWidth = 1;
  for (let c = 1; c <= courses; c++) {
    const t = c / (courses + 1);
    const yy = yTop + (yBase - yTop) * t + depth * 0.42 * t;
    ctx.beginPath();
    ctx.ellipse(0, yy, rx * (0.96 + 0.05 * t), depth * 0.46 * (0.75 + 0.35 * t), 0, 0.08, Math.PI - 0.08);
    ctx.stroke();
  }
  for (let i = -2; i <= 2; i++) {
    const xx = (i / 3) * rx * 0.86;
    ctx.beginPath();
    ctx.moveTo(xx, yTop + rx * 0.12);
    ctx.lineTo(xx * 0.94, yBase + depth * 0.36);
    ctx.stroke();
  }
  ctx.restore();
  if (opts.inlay) {
    ctx.strokeStyle = alpha(opts.inlay, 0.8);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, yTop + (yBase - yTop) * 0.48 + depth * 0.2, rx * 0.87, depth * 0.42, 0, 0.12, Math.PI - 0.12);
    ctx.stroke();
  }
  // top cap
  fillEllipse(ctx, 0, yTop, rx + 1.2, depth + 1.2, '#16212e');
  fillEllipse(
    ctx,
    0,
    yTop - 1,
    rx,
    depth,
    linearGrad(ctx, -rx, yTop - depth, rx, yTop + depth, [
      [0, ST.hi],
      [0.5, ST.mid],
      [1, ST.dark],
    ]),
  );
  fillEllipse(ctx, 0, yTop - 1, rx * 0.72, depth * 0.66, 'rgba(8,15,24,0.55)');
  fillEllipse(ctx, 0, yTop - 1.6, rx * 0.66, depth * 0.56, 'rgba(52,70,90,0.75)');
  // snow sitting on the rampart
  softBlob(ctx, -rx * 0.62, yTop - depth * 0.5, rx * 0.44, depth * 0.62, ST.snowHi, 0.9);
  softBlob(ctx, rx * 0.56, yTop + depth * 0.24, rx * 0.38, depth * 0.5, ST.snowLight, 0.82);
}

/* ------------------------------------------------------------------ */
/* Wood, cloth & metal                                                 */
/* ------------------------------------------------------------------ */

export function timberPost(
  ctx: CanvasRenderingContext2D,
  x: number,
  yTop: number,
  yBottom: number,
  w: number,
  light: string = ST.woodHi,
  mid: string = ST.woodMid,
  dark: string = ST.woodDark,
): void {
  ctx.fillStyle = dark;
  ctx.beginPath();
  rr(ctx, x - w / 2, yTop, w, yBottom - yTop, w * 0.32);
  ctx.fill();
  ctx.fillStyle = linearGrad(ctx, x - w / 2, 0, x + w / 2, 0, [
    [0, light],
    [0.42, mid],
    [1, dark],
  ]);
  ctx.beginPath();
  rr(ctx, x - w / 2 + 0.7, yTop + 0.5, w - 1.4, yBottom - yTop - 1, w * 0.28);
  ctx.fill();
  // grain
  ctx.strokeStyle = alpha(dark, 0.45);
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.12, yTop + 4);
  ctx.lineTo(x + w * 0.08, yBottom - 4);
  ctx.stroke();
  // snow cap
  fillEllipse(ctx, x - w * 0.12, yTop, w * 0.62, w * 0.34, alpha(ST.snowHi, 0.92));
}

export function timberBeam(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w: number,
  light: string = ST.woodHi,
  dark: string = ST.woodDark,
): void {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const len = Math.hypot(x1 - x0, y1 - y0);
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(a);
  ctx.fillStyle = dark;
  ctx.beginPath();
  rr(ctx, -1, -w / 2, len + 2, w, w * 0.4);
  ctx.fill();
  ctx.fillStyle = linearGrad(ctx, 0, -w / 2, 0, w / 2, [
    [0, light],
    [0.45, mixHex(light, dark, 0.55)],
    [1, dark],
  ]);
  ctx.beginPath();
  rr(ctx, 0, -w / 2 + 0.7, len, w - 1.4, w * 0.32);
  ctx.fill();
  ctx.restore();
}

/** Hanging or streaming cloth with a shaded fold and optional trim. */
export function cloth(
  ctx: CanvasRenderingContext2D,
  pts: number[],
  colA: string,
  colB: string,
  trim?: string,
  trimPts?: number[],
): void {
  fillPoly(ctx, pts, colA);
  // shaded lower fold
  ctx.save();
  polygon(ctx, pts);
  ctx.clip();
  const xs = pts.filter((_, i) => i % 2 === 0);
  const ys = pts.filter((_, i) => i % 2 === 1);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  ctx.fillStyle = linearGrad(ctx, minX, minY, maxX, maxY, [
    [0, alpha(colB, 0)],
    [1, alpha(colB, 0.85)],
  ]);
  ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
  // highlight fold
  ctx.fillStyle = linearGrad(ctx, minX, minY, minX + (maxX - minX) * 0.5, maxY, [
    [0, 'rgba(255,255,255,0.2)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  ctx.fillRect(minX, minY, (maxX - minX) * 0.5, maxY - minY);
  ctx.restore();
  if (trim) {
    polygon(ctx, pts);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  if (trim && trimPts) {
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(trimPts[0], trimPts[1]);
    for (let i = 2; i < trimPts.length; i += 2) ctx.lineTo(trimPts[i], trimPts[i + 1]);
    ctx.stroke();
  }
}

/** A small glowing crystal shard. */
export function iceCrystal(
  ctx: CanvasRenderingContext2D,
  x: number,
  yBase: number,
  h: number,
  w: number,
  c: { hi: string; mid: string; deep: string; core?: string },
  lean = 0,
): void {
  const tipX = x + lean;
  const tipY = yBase - h;
  const shoulderY = yBase - h * 0.42;
  const hl = w * 0.5;
  const hr = w * 0.42;
  // outer silhouette (left facet)
  polygon(ctx, [x - hl, yBase, x - hl * 0.92, shoulderY, tipX, tipY, x - 0.5, yBase]);
  ctx.fillStyle = linearGrad(ctx, x - hl, yBase, tipX, tipY, [
    [0, c.deep],
    [0.5, c.mid],
    [1, c.hi],
  ]);
  ctx.fill();
  // right facet
  polygon(ctx, [x - 0.5, yBase, tipX, tipY, x + hr * 0.95, shoulderY, x + hr, yBase]);
  ctx.fillStyle = linearGrad(ctx, tipX, tipY, x + hr, yBase, [
    [0, c.mid],
    [0.6, c.deep],
    [1, '#06182b'],
  ]);
  ctx.fill();
  // bright ridge
  ctx.strokeStyle = alpha(c.hi, 0.9);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY + 1);
  ctx.lineTo(x - 0.5, yBase - 0.5);
  ctx.stroke();
  // facet seams
  ctx.strokeStyle = alpha(c.hi, 0.42);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x - hl * 0.92, shoulderY);
  ctx.lineTo(x - 0.5, yBase - h * 0.2);
  ctx.lineTo(x + hr * 0.95, shoulderY);
  ctx.stroke();
  // rim glint
  ctx.strokeStyle = alpha('#ffffff', 0.55);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY + 2);
  ctx.lineTo(x - hl * 0.7, shoulderY - 2);
  ctx.stroke();
  // inner glow
  if (c.core) {
    softBlob(ctx, x, yBase - h * 0.38, w * 0.9, h * 0.42, c.core, 0.5);
    sparkle(ctx, x - w * 0.1, yBase - h * 0.62, Math.max(2.2, w * 0.22), 0.1, 0.24);
    ctx.fillStyle = alpha('#ffffff', 0.9);
    ctx.fill();
  }
}

/** Soft additive glow blob baked into a sprite. */
export function bakedGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a = 0.6): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, alpha(color, a));
  g.addColorStop(0.4, alpha(color, a * 0.5));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Ember / coal pile (small pile of glowing coals with tiny sparks). */
export function coalPile(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, hot = '#ff9a62'): void {
  softBlob(ctx, x + 1.5, y + 2, r * 1.6, r * 1.2, '#0a0708', 0.65);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.3;
    const dx = Math.cos(a) * r * 0.62;
    const dy = Math.sin(a) * r * 0.36;
    fillEllipse(ctx, x + dx, y + dy, r * 0.42, r * 0.3, i % 2 ? '#2a1c18' : '#3d2a22', 0.3);
  }
  bakedGlow(ctx, x, y - r * 0.2, r * 2.2, hot, 0.55);
  fillEllipse(ctx, x, y - r * 0.2, r * 0.62, r * 0.36, hot);
  fillEllipse(ctx, x - r * 0.12, y - r * 0.3, r * 0.36, r * 0.2, '#ffe2ae');
  sparkle(ctx, x - r * 0.4, y - r * 0.7, r * 0.32, 0.2, 0.2);
  ctx.fillStyle = 'rgba(255,224,160,0.9)';
  ctx.fill();
}

/** Small round rivet / stud. */
export function rivet(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color = ST.gold): void {
  fillEllipse(ctx, x + 0.4, y + 0.5, r * 1.05, r * 1.05, 'rgba(4,8,14,0.65)');
  fillEllipse(ctx, x, y, r, r, alpha(color, 0.95));
  fillEllipse(ctx, x - r * 0.3, y - r * 0.32, r * 0.45, r * 0.45, 'rgba(255,252,235,0.9)');
}

/** Draw a small four-point/six-point rune glyph centred at (x, y). */
export function runeGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  color: string,
  kind: 'star' | 'eye' | 'diamond' | 'arrow' | 'leaf' | 'moon' | 'trident' | 'flame' = 'star',
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1, s * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (kind) {
    case 'star':
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * s, Math.sin(a) * s);
        ctx.lineTo(-Math.cos(a) * s, -Math.sin(a) * s);
        ctx.stroke();
      }
      break;
    case 'eye':
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.quadraticCurveTo(0, -s * 0.8, s, 0);
      ctx.quadraticCurveTo(0, s * 0.8, -s, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.32, 0, TAU);
      ctx.fill();
      break;
    case 'diamond':
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.68, 0);
      ctx.lineTo(0, s);
      ctx.lineTo(-s * 0.68, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.18, 0, TAU);
      ctx.fill();
      break;
    case 'arrow':
      ctx.beginPath();
      ctx.moveTo(0, s);
      ctx.lineTo(0, -s);
      ctx.moveTo(-s * 0.55, -s * 0.35);
      ctx.lineTo(0, -s);
      ctx.lineTo(s * 0.55, -s * 0.35);
      ctx.stroke();
      break;
    case 'leaf':
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.quadraticCurveTo(s * 0.9, -s * 0.2, 0, s);
      ctx.quadraticCurveTo(-s * 0.9, -s * 0.2, 0, -s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.8);
      ctx.lineTo(0, s * 0.8);
      ctx.stroke();
      break;
    case 'moon':
      ctx.beginPath();
      ctx.arc(0, 0, s, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.arc(s * 0.42, 0, s * 0.78, Math.PI * 0.42, -Math.PI * 0.42, true);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'trident':
      ctx.beginPath();
      ctx.moveTo(0, s);
      ctx.lineTo(0, -s);
      ctx.moveTo(-s * 0.62, -s * 0.45);
      ctx.lineTo(-s * 0.62, -s * 0.9);
      ctx.moveTo(s * 0.62, -s * 0.45);
      ctx.lineTo(s * 0.62, -s * 0.9);
      ctx.moveTo(-s * 0.66, -s * 0.45);
      ctx.quadraticCurveTo(0, -s * 0.1, s * 0.66, -s * 0.45);
      ctx.stroke();
      break;
    case 'flame':
      ctx.beginPath();
      ctx.moveTo(0, s);
      ctx.quadraticCurveTo(-s * 0.85, s * 0.2, -s * 0.2, -s * 0.25);
      ctx.quadraticCurveTo(-s * 0.1, -s * 0.7, 0, -s);
      ctx.quadraticCurveTo(s * 0.35, -s * 0.45, s * 0.3, -s * 0.2);
      ctx.quadraticCurveTo(s * 0.85, s * 0.2, 0, s);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

/** Pre-rendered soft light dot used inside sprites (not additive on the main canvas). */
export function brightDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, core = '#ffffff'): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, core);
  g.addColorStop(0.28, color);
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

export { alpha, mixHex, fillEllipse, fillPoly, linearGrad, polygon, radialGrad, rr, sparkle, TAU, softBlob };
