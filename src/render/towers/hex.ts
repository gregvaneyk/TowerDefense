/**
 * Hexbinder — crooked effigies, skull charms and bubbling cauldrons.
 * Mastery A (Plaguebringer): overgrown green plague-cauldron, beaked mask totem, flies and spores.
 * Mastery B (Soulreaper): a hooded reaper effigy beneath a great crescent scythe, pale ghost-lantern brew.
 */
import type { FamilyArt } from './types';
import {
  ST,
  softBlob,
  plinth,
  cloth,
  bakedGlow,
  runeGlyph,
  alpha,
  fillEllipse,
  fillPoly,
  linearGrad,
  radialGrad,
  rr,
  sparkle,
  TAU,
  levelOf,
  type TierKey,
} from './prims';

interface HexPal {
  woodHi: string;
  woodMid: string;
  woodDark: string;
  woodDeep: string;
  flame: string;
  flameHi: string;
  flameDeep: string;
  brew: string;
  brewHi: string;
  bone: string;
  boneShade: string;
  clothA: string;
  clothB: string;
  trim: string;
  robeHi: string;
  robeMid: string;
  robeLo: string;
  groundGlow: string;
}

function hexPal(tier: TierKey): HexPal {
  if (tier === '4a') {
    return {
      woodHi: '#8a9a68',
      woodMid: '#4f5d3a',
      woodDark: '#28331f',
      woodDeep: '#10160d',
      flame: '#b8ff6e',
      flameHi: '#f2ffd0',
      flameDeep: '#3f8a2b',
      brew: '#a8f05c',
      brewHi: '#f0ffc2',
      bone: '#e9e2c8',
      boneShade: '#8a8a68',
      clothA: '#6f8a44',
      clothB: '#2c3d1b',
      trim: '#d9f08a',
      robeHi: '#9cb56a',
      robeMid: '#576b36',
      robeLo: '#222e16',
      groundGlow: '#8fe24a',
    };
  }
  if (tier === '4b') {
    return {
      woodHi: '#83708f',
      woodMid: '#4a3a56',
      woodDark: '#251c2e',
      woodDeep: '#0f0b14',
      flame: '#d9c2ff',
      flameHi: '#f6efff',
      flameDeep: '#6a4bb5',
      brew: '#d8b4ff',
      brewHi: '#fff0ff',
      bone: '#e6dff2',
      boneShade: '#827a99',
      clothA: '#5e3a7a',
      clothB: '#26143a',
      trim: '#f0c4ff',
      robeHi: '#7c6a9e',
      robeMid: '#43335e',
      robeLo: '#1a1228',
      groundGlow: '#c08cff',
    };
  }
  const lvl = levelOf(tier);
  return {
    woodHi: lvl >= 2 ? '#8a6f7c' : '#836a70',
    woodMid: lvl >= 2 ? '#56444f' : '#50404a',
    woodDark: '#2c222b',
    woodDeep: '#130e14',
    flame: lvl >= 3 ? '#c9a8ff' : '#bd9cff',
    flameHi: '#f6ecff',
    flameDeep: '#54348f',
    brew: lvl >= 3 ? '#9ff07a' : '#8ce06c',
    brewHi: '#e6ffc4',
    bone: '#e6dcc6',
    boneShade: '#8a816f',
    clothA: lvl >= 2 ? '#5b3a78' : '#4d3a6e',
    clothB: '#22143c',
    trim: '#d2b0ff',
    robeHi: lvl >= 2 ? '#6c5588' : '#5e4b7c',
    robeMid: '#3a2b52',
    robeLo: '#170f26',
    groundGlow: '#a184ff',
  };
}

/* ------------------------------------------------------------------ */
/* Parts                                                               */
/* ------------------------------------------------------------------ */

function mushroom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  cap: string,
  capHi: string,
  stem = '#d8cfb8',
  spots = '#f4ffd8',
): void {
  fillEllipse(ctx, x + 1, y + 1.6, r * 1.3, r * 0.6, 'rgba(2,5,10,0.55)');
  // stem
  fillPoly(ctx, [x - r * 0.22, y + 1, x - r * 0.16, y - r * 0.72, x + r * 0.2, y - r * 0.72, x + r * 0.28, y + 1], stem);
  ctx.fillStyle = alpha('#3a3328', 0.4);
  fillPoly(ctx, [x + r * 0.04, y + 0.6, x + r * 0.06, y - r * 0.7, x + r * 0.2, y - r * 0.7, x + r * 0.26, y + 0.8], alpha('#3a3328', 0.35));
  // cap
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.7, r, r * 0.68, 0, Math.PI, TAU);
  ctx.quadraticCurveTo(x + r * 0.5, y - r * 0.5, x, y - r * 0.46);
  ctx.quadraticCurveTo(x - r * 0.5, y - r * 0.5, x - r, y - r * 0.7);
  ctx.closePath();
  ctx.fillStyle = linearGrad(ctx, x - r, y - r * 1.3, x + r, y - r * 0.5, [
    [0, capHi],
    [0.5, cap],
    [1, alpha(cap, 0.8)],
  ]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,12,18,0.65)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // spots
  for (let i = 0; i < 3; i++) {
    const a = -2.5 + i * 0.7;
    fillEllipse(ctx, x + Math.cos(a) * r * 0.5, y - r * 0.84 + Math.sin(a) * r * 0.14, r * 0.13, r * 0.1, spots);
  }
  bakedGlow(ctx, x, y - r * 0.8, r * 2.4, cap, 0.28);
}

function skull(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, bone: string, shade: string, tilt = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  softBlob(ctx, r * 0.3, r * 0.5, r * 1.5, r * 1.1, '#02050c', 0.55);
  // cranium
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.12, r, r * 0.88, 0, 0, TAU);
  ctx.fillStyle = linearGrad(ctx, -r, -r, r, r, [
    [0, '#f6f0de'],
    [0.5, bone],
    [1, shade],
  ]);
  ctx.fill();
  ctx.strokeStyle = alpha('#181420', 0.7);
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // jaw
  ctx.beginPath();
  ctx.moveTo(-r * 0.56, r * 0.5);
  ctx.quadraticCurveTo(-r * 0.58, r * 1.06, 0, r * 1.08);
  ctx.quadraticCurveTo(r * 0.58, r * 1.06, r * 0.56, r * 0.5);
  ctx.closePath();
  ctx.fillStyle = linearGrad(ctx, -r, r * 0.4, r, r * 1.1, [
    [0, bone],
    [1, shade],
  ]);
  ctx.fill();
  ctx.stroke();
  // eye sockets
  fillEllipse(ctx, -r * 0.38, -r * 0.06, r * 0.27, r * 0.32, '#0d0c13', 0.1);
  fillEllipse(ctx, r * 0.38, -r * 0.06, r * 0.27, r * 0.32, '#0d0c13', -0.1);
  // ember pinpoints
  fillEllipse(ctx, -r * 0.36, -r * 0.02, r * 0.09, r * 0.1, alpha('#c8ff8a', 0.9));
  fillEllipse(ctx, r * 0.4, -r * 0.02, r * 0.09, r * 0.1, alpha('#c8ff8a', 0.9));
  // nose cavity
  fillPoly(ctx, [0, r * 0.14, -r * 0.13, r * 0.42, r * 0.13, r * 0.42], '#12101a');
  // teeth
  ctx.strokeStyle = alpha('#2c2432', 0.8);
  ctx.lineWidth = 0.8;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(i * r * 0.2, r * 0.68);
    ctx.lineTo(i * r * 0.2, r * 1.02);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-r * 0.4, r * 0.84);
  ctx.lineTo(r * 0.4, r * 0.84);
  ctx.stroke();
  // crack
  ctx.beginPath();
  ctx.moveTo(r * 0.2, -r * 0.86);
  ctx.lineTo(r * 0.34, -r * 0.52);
  ctx.lineTo(r * 0.26, -r * 0.36);
  ctx.stroke();
  ctx.restore();
}

function candle(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, flame: string): void {
  fillEllipse(ctx, x + 1, y + 1.4, 5.4, 2.6, 'rgba(2,5,10,0.55)');
  ctx.fillStyle = '#cdbfa2';
  ctx.beginPath();
  rr(ctx, x - 2.2, y - h, 4.4, h, 1.4);
  ctx.fill();
  ctx.fillStyle = '#8d8068';
  ctx.beginPath();
  rr(ctx, x + 0.4, y - h, 1.8, h, 0.8);
  ctx.fill();
  // wax drips
  fillEllipse(ctx, x - 2.6, y - h + 2.6, 1.4, 2.4, '#e6d8b8');
  fillEllipse(ctx, x + 2.4, y - h + 4.4, 1.2, 2.6, '#e6d8b8');
  // flame
  fillPoly(ctx, [x, y - h - 7.4, x + 2.4, y - h - 3.4, x + 1.2, y - h - 0.6, x - 1.4, y - h - 1.4, x - 2.4, y - h - 3.6], flame);
  fillEllipse(ctx, x, y - h - 2.6, 1, 2, '#fff7d8');
  bakedGlow(ctx, x, y - h - 3.4, 12, flame, 0.6);
}

function cauldron(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, p: HexPal, big = false): void {
  softBlob(ctx, x + 2, y + r * 0.72, r * 1.6, r * 0.85, '#02050c', 0.72);
  // fire under the pot
  bakedGlow(ctx, x, y + r * 0.72, r * 1.5, p.groundGlow, 0.55);
  // legs
  for (const s of [-1, 1]) {
    ctx.strokeStyle = '#1a1620';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + s * r * 0.62, y + r * 0.4);
    ctx.lineTo(x + s * r * 0.82, y + r * 0.88);
    ctx.stroke();
  }
  // belly
  const belly = ctx.createRadialGradient(x - r * 0.34, y - r * 0.2, r * 0.1, x, y, r * 1.18);
  belly.addColorStop(0, '#5c5470');
  belly.addColorStop(0.34, '#2b2635');
  belly.addColorStop(0.78, '#15121c');
  belly.addColorStop(1, '#09080e');
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.06, r, r * 0.88, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,5,9,0.9)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  // belly rim highlight (left)
  ctx.strokeStyle = 'rgba(210,200,240,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.06, r * 0.9, r * 0.78, 0, Math.PI * 1.05, Math.PI * 1.55);
  ctx.stroke();
  // band with studs
  ctx.strokeStyle = '#6b5a46';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.1, r * 0.98, r * 0.84, 0, 0.35, Math.PI - 0.35);
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const a = 0.6 + i * 0.5;
    fillEllipse(ctx, x + Math.cos(a) * r * 0.96, y - r * 0.1 + Math.sin(a) * r * 0.82, 1.3, 1.3, '#e6c47e');
  }
  // rim
  fillEllipse(ctx, x, y - r * 0.76, r * 1.08, r * 0.42, '#100e16');
  fillEllipse(ctx, x, y - r * 0.8, r * 1.06, r * 0.38, linearGrad(ctx, x - r, y - r * 1.2, x + r, y - r * 0.5, [
    [0, '#8b7f98'],
    [0.4, '#4a4258'],
    [1, '#1b1723'],
  ]));
  // brew surface
  const brewGrad = ctx.createRadialGradient(x - r * 0.24, y - r * 0.86, 0, x, y - r * 0.82, r * 0.96);
  brewGrad.addColorStop(0, p.brewHi);
  brewGrad.addColorStop(0.36, p.brew);
  brewGrad.addColorStop(0.86, p.flameDeep);
  brewGrad.addColorStop(1, alpha(p.flameDeep, 0.6));
  ctx.fillStyle = brewGrad;
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.82, r * 0.86, r * 0.27, 0, 0, TAU);
  ctx.fill();
  // bubbles
  const bubbles: Array<[number, number, number]> = [
    [-r * 0.4, -r * 0.86, r * 0.14],
    [r * 0.12, -r * 0.9, r * 0.19],
    [r * 0.46, -r * 0.8, r * 0.11],
    [-r * 0.06, -r * 0.76, r * 0.09],
  ];
  for (const [bx, by, br] of bubbles) {
    ctx.beginPath();
    ctx.arc(x + bx, y + by, br, 0, TAU);
    ctx.fillStyle = alpha(p.flame, 0.85);
    ctx.fill();
    ctx.strokeStyle = alpha(p.flameHi, 0.9);
    ctx.lineWidth = 0.9;
    ctx.stroke();
    fillEllipse(ctx, x + bx - br * 0.3, y + by - br * 0.3, br * 0.3, br * 0.26, 'rgba(255,255,255,0.85)');
  }
  bakedGlow(ctx, x, y - r * 0.88, r * 1.9, p.flame, 0.62);
  // wispy steam curls
  ctx.strokeStyle = alpha(p.flame, 0.34);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const sx = x + (i - 1) * r * 0.44;
    ctx.beginPath();
    ctx.moveTo(sx, y - r * 1.0);
    ctx.bezierCurveTo(sx - 5, y - r * 1.4, sx + 6, y - r * 1.7, sx - 1, y - r * 2.05);
    ctx.stroke();
  }
  if (big) {
    // overflow drips
    for (const s of [-1, 1]) {
      ctx.strokeStyle = alpha(p.brew, 0.8);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x + s * r * 0.74, y - r * 0.72);
      ctx.quadraticCurveTo(x + s * r * 0.96, y - r * 0.3, x + s * r * 0.86, y + r * 0.12);
      ctx.stroke();
    }
  }
}

function hexWitch(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, p: HexPal): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  fillEllipse(ctx, 1.5, 2.4, 11, 5, 'rgba(2,5,10,0.62)');
  // robe
  fillPoly(ctx, [-6.6, -22, 4.6, -23, 9, -9, 11, 3, -11, 3.4, -8.6, -9], linearGrad(ctx, -10, -23, 9, 4, [
    [0, p.robeHi],
    [0.45, p.robeMid],
    [1, p.robeLo],
  ]));
  ctx.strokeStyle = alpha(p.robeLo, 0.9);
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // hem ragged
  ctx.fillStyle = alpha(p.robeLo, 0.9);
  for (let i = 0; i < 4; i++) fillPoly(ctx, [-9 + i * 5, 2.6, -6.6 + i * 5, 6.4, -4 + i * 5, 2.8], alpha(p.robeLo, 0.9));
  // trim
  ctx.strokeStyle = alpha(p.trim, 0.75);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.quadraticCurveTo(0, 2, 8.6, 0);
  ctx.stroke();
  // arms
  ctx.strokeStyle = p.robeMid;
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, -16);
  ctx.quadraticCurveTo(9, -15, 12, -20);
  ctx.stroke();
  // staff (gnarled)
  ctx.strokeStyle = '#1c1620';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(11, 3);
  ctx.quadraticCurveTo(12.4, -14, 13.2, -32);
  ctx.stroke();
  ctx.strokeStyle = p.woodHi;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(10.4, 2);
  ctx.quadraticCurveTo(11.6, -14, 12.6, -31);
  ctx.stroke();
  // crook + lantern charm
  ctx.strokeStyle = '#2a2230';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(11.4, -36, 4.8, -0.4, Math.PI * 1.1);
  ctx.stroke();
  bakedGlow(ctx, 8.6, -38, 13, p.flame, 0.78);
  fillEllipse(ctx, 8.6, -38, 3.2, 3.6, p.flame);
  fillEllipse(ctx, 8.2, -38.6, 1.4, 1.8, p.flameHi);
  // hood + hat
  fillPoly(ctx, [-6.4, -22, -5, -28.4, -0.6, -31, 3.6, -28.6, 5, -22.6, 0, -21], p.robeMid);
  // face shadow
  fillEllipse(ctx, 0.4, -26, 3.6, 4, 'rgba(7,9,15,0.95)');
  fillEllipse(ctx, -0.9, -26.4, 1, 0.8, p.flameHi);
  fillEllipse(ctx, 1.9, -26.4, 1, 0.8, p.flameHi);
  // hat brim
  fillEllipse(ctx, 0, -30.6, 10.6, 3.4, p.robeLo);
  fillEllipse(ctx, 0, -31.4, 10, 2.8, p.robeMid);
  // hat cone (leaning)
  fillPoly(ctx, [-5.2, -31.6, 5.2, -32, 6.6, -38, -7.4, -49, -2.6, -38], linearGrad(ctx, -7, -49, 7, -32, [
    [0, p.robeHi],
    [0.5, p.robeMid],
    [1, p.robeLo],
  ]));
  ctx.strokeStyle = alpha(p.trim, 0.8);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-5, -33.6);
  ctx.quadraticCurveTo(0, -32.4, 5.4, -34);
  ctx.stroke();
  fillEllipse(ctx, -6.6, -48.4, 1.4, 1.4, p.trim);
  ctx.restore();
}

function gnarledTrunk(
  ctx: CanvasRenderingContext2D,
  x: number,
  yBase: number,
  top: number,
  width: number,
  p: HexPal,
  lean = 0,
  forks = 2,
): void {
  // shadow
  softBlob(ctx, x + 4, yBase + 3, width * 2.4, width * 0.9, '#02050c', 0.66);
  // roots
  for (const s of [-1, 1]) {
    ctx.strokeStyle = p.woodDark;
    ctx.lineWidth = width * 0.34;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + s * width * 0.3, yBase - 2);
    ctx.quadraticCurveTo(x + s * width * 1.2, yBase + 0.4, x + s * width * 1.9, yBase + 4.6);
    ctx.stroke();
    ctx.strokeStyle = alpha(p.woodHi, 0.55);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + s * width * 0.4, yBase - 4);
    ctx.quadraticCurveTo(x + s * width * 1.1, yBase - 2.6, x + s * width * 1.7, yBase + 1.6);
    ctx.stroke();
  }
  // trunk body: wavy tapered column
  const steps = 8;
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const yy = yBase + (top - yBase) * t;
    const bend = Math.sin(t * 3.4 + x * 0.3) * width * 0.4 + lean * t;
    const half = width * (0.62 - t * 0.3) * (1 + Math.sin(t * 5) * 0.06);
    left.push(x + bend - half, yy);
    right.push(x + bend + half, yy);
  }
  ctx.beginPath();
  ctx.moveTo(left[0], left[1]);
  for (let i = 2; i < left.length; i += 2) ctx.lineTo(left[i], left[i + 1]);
  for (let i = right.length - 2; i >= 0; i -= 2) ctx.lineTo(right[i], right[i + 1]);
  ctx.closePath();
  const g = linearGrad(ctx, x - width, 0, x + width, 0, [
    [0, p.woodHi],
    [0.32, p.woodMid],
    [0.72, p.woodDark],
    [1, p.woodDeep],
  ]);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(3,5,9,0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // bark grain
  ctx.strokeStyle = alpha(p.woodDeep, 0.6);
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const ox = (i - 1.5) * width * 0.28;
    ctx.beginPath();
    ctx.moveTo(x + ox, yBase - 6);
    ctx.bezierCurveTo(x + ox - 2.4, yBase - (yBase - top) * 0.3, x + ox + 3, yBase - (yBase - top) * 0.6, x + ox * 0.5 + lean * 0.7, top + 6);
    ctx.stroke();
  }
  ctx.strokeStyle = alpha(p.woodHi, 0.4);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - width * 0.42, yBase - 8);
  ctx.quadraticCurveTo(x - width * 0.5 + lean * 0.4, (yBase + top) / 2, x - width * 0.2 + lean * 0.8, top + 8);
  ctx.stroke();
  // branches / antler forks
  for (let i = 0; i < forks; i++) {
    const s = i === 0 ? -1 : 1;
    const by = top + 4 + i * 8;
    const bx = x + lean * 0.86 + s * 1.5;
    const ex = bx + s * (width * 2.3);
    const ey = by - width * 1.2 - i * 2;
    ctx.strokeStyle = p.woodDark;
    ctx.lineWidth = width * 0.36;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by + 4);
    ctx.quadraticCurveTo(bx + s * width * 1.1, by - width * 0.4, ex, ey);
    ctx.stroke();
    ctx.strokeStyle = p.woodMid;
    ctx.lineWidth = width * 0.2;
    ctx.beginPath();
    ctx.moveTo(bx, by + 2);
    ctx.quadraticCurveTo(bx + s * width * 1.05, by - width * 0.5, ex - s * 2, ey + 1.4);
    ctx.stroke();
    ctx.strokeStyle = alpha(p.woodHi, 0.55);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx + s * 1.4, by);
    ctx.quadraticCurveTo(bx + s * width * 1.1, by - width * 0.6, ex - s * 2, ey - 1);
    ctx.stroke();
    // twig
    ctx.strokeStyle = p.woodDark;
    ctx.lineWidth = width * 0.16;
    ctx.beginPath();
    ctx.moveTo(ex - s * width * 0.5, ey + 3);
    ctx.quadraticCurveTo(ex - s * width * 0.3, ey - 8, ex + s * 4, ey - 12);
    ctx.stroke();
  }
}

function hangingCharm(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, p: HexPal, kind: 'bone' | 'skull' | 'gem'): void {
  ctx.strokeStyle = '#a8996e';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + 1.4, y + len * 0.5, x, y + len);
  ctx.stroke();
  if (kind === 'skull') skull(ctx, x, y + len + 2, 4.4, p.bone, p.boneShade, 0.1);
  else if (kind === 'gem') {
    bakedGlow(ctx, x, y + len + 2, 10, p.flame, 0.62);
    fillPoly(ctx, [x, y + len - 3, x + 3.4, y + len + 2, x, y + len + 7, x - 3.4, y + len + 2], p.flame);
    fillPoly(ctx, [x - 0.8, y + len - 1, x + 0.8, y + len + 0.4, x - 1.2, y + len + 3], p.flameHi);
  } else {
    fillEllipse(ctx, x, y + len, 2, 5.4, p.bone, 0.25);
    fillEllipse(ctx, x - 1, y + len - 1.4, 0.9, 3.6, '#fff9e8', 0.25);
  }
}

/* ------------------------------------------------------------------ */
/* Base                                                                */
/* ------------------------------------------------------------------ */

function drawBase(ctx: CanvasRenderingContext2D, tier: TierKey): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  const p = hexPal(tier);

  // boggy ground patch instead of a stone plinth
  softBlob(ctx, 4, 13, 54, 28, '#02050c', 0.72);
  softBlob(ctx, 0, 10, 42, 22, '#0c0a10', 0.9);
  softBlob(ctx, -3, 8, 33, 17, '#1a1420', 0.9);
  // sickly pool glow
  softBlob(ctx, 0, 10, 36, 16, p.groundGlow, 0.16);
  softBlob(ctx, 12, 12, 20, 8, p.brew, 0.18);

  // bones, roots & pebbles
  for (let i = 0; i < 4; i++) {
    const a = i * 1.5 + 0.4;
    const rx = 30;
    ctx.save();
    ctx.translate(Math.cos(a) * rx, 10 + Math.sin(a) * 14);
    ctx.rotate(a + 0.8);
    ctx.fillStyle = p.boneShade;
    ctx.beginPath();
    rr(ctx, -6, -1.4, 12, 2.8, 1.4);
    ctx.fill();
    fillEllipse(ctx, -6, 0, 2, 2, p.bone);
    fillEllipse(ctx, 6, 0, 2, 2, p.bone);
    ctx.restore();
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.25 + 0.2;
    const x = Math.cos(a) * 32;
    const y = 11 + Math.sin(a) * 14;
    fillEllipse(ctx, x, y, 3.6, 2.2, alpha(p.woodDark, 0.9), a);
    fillEllipse(ctx, x - 0.6, y - 0.6, 2, 1, alpha(p.woodMid, 0.7), a);
  }

  if (A) {
    // ---- Plaguebringer ----------------------------------------------
    // huge effigy with beaked plague mask
    gnarledTrunk(ctx, -4, 9, -48, 10.5, p, -2, 2);
    // toadstools
    mushroom(ctx, -28, 14, 8.4, '#c8e86a', '#f6ffc4', '#e6e0c2', '#ffffff');
    mushroom(ctx, -21, 18, 6.4, '#a8d65c', '#f0ffc2', '#d8d2b4', '#ffffff');
    mushroom(ctx, 28, 16, 7.4, '#d6f080', '#ffffff', '#e6e0c2', '#ffffff');
    mushroom(ctx, 20, 20, 5.2, '#b4dc62', '#f0ffc2', '#d8d2b4', '#ffffff');
    // plague doctor mask on the trunk
    ctx.save();
    ctx.translate(-5, -38);
    ctx.rotate(-0.12);
    softBlob(ctx, 2, 3, 16, 12, '#02050c', 0.6);
    // hood behind
    fillPoly(ctx, [-11, -6, -8, -16, -1, -20, 7, -16, 9, -4, 2, 2], linearGrad(ctx, -10, -20, 8, 2, [
      [0, p.robeHi],
      [0.5, p.robeMid],
      [1, p.robeLo],
    ]));
    // mask (white-beaked skull)
    fillEllipse(ctx, 0, -7, 8.4, 8.6, p.bone);
    fillPoly(ctx, [4, -9, 20, -3.4, 5.4, -1.4, 1.6, -4], linearGrad(ctx, 3, -9, 20, -2, [
      [0, '#f6f2de'],
      [0.6, p.bone],
      [1, p.boneShade],
    ]));
    fillEllipse(ctx, -3, -9, 2.6, 3.2, '#0e1210');
    fillEllipse(ctx, 2.4, -10, 2.4, 3, '#0e1210');
    fillEllipse(ctx, -3, -8.6, 1.2, 1.2, '#d2ff8e');
    fillEllipse(ctx, 2.4, -9.6, 1.2, 1.2, '#d2ff8e');
    bakedGlow(ctx, 0, -8, 16, '#b8ff6e', 0.6);
    ctx.strokeStyle = alpha(p.boneShade, 0.85);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-6, -11);
    ctx.lineTo(-2.6, -3.6);
    ctx.stroke();
    ctx.restore();
    // antler charms
    hangingCharm(ctx, -21, -48, 14, p, 'gem');
    hangingCharm(ctx, 12, -44, 12, p, 'skull');
    // the great plague cauldron
    cauldron(ctx, 13, 14, 14.6, p, true);
    // flies: tiny dark specks with pale wings
    for (const [fx, fy] of [[-16, -58], [-8, -66], [16, -62], [24, -46], [-26, -38], [6, -72], [28, -14], [-6, -26]] as Array<[number, number]>) {
      fillEllipse(ctx, fx, fy, 1.3, 1.9, '#141218');
      fillEllipse(ctx, fx - 2, fy - 1.6, 2.2, 1, alpha('#e6f0d0', 0.6), -0.5);
      fillEllipse(ctx, fx + 2, fy - 1.6, 2.2, 1, alpha('#e6f0d0', 0.6), 0.5);
    }
    // spores
    for (let i = 0; i < 14; i++) {
      const a = i * 1.9;
      fillEllipse(ctx, Math.cos(a) * (18 + i * 1.2), -22 - i * 3.2, 1.3, 1.3, alpha('#d8ff9a', 0.5));
    }
    softBlob(ctx, 0, -12, 42, 32, '#9fe04a', 0.14);
    return;
  }

  if (B) {
    // ---- Soulreaper -------------------------------------------------
    // hooded reaper effigy
    gnarledTrunk(ctx, -2, 9, -50, 10, p, 1, 1);
    // tall hooded figure built into the trunk
    ctx.save();
    ctx.translate(-2, -28);
    // hood
    fillPoly(ctx, [-13, 16, -15, -4, -11, -19, -3, -28, 7, -27, 14, -17, 16, -2, 12, 16, 4, 22, -6, 22], linearGrad(ctx, -15, -28, 14, 22, [
      [0, p.robeHi],
      [0.42, p.robeMid],
      [0.8, p.robeLo],
      [1, '#090611'],
    ]));
    ctx.strokeStyle = 'rgba(4,3,8,0.9)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // hood folds
    ctx.strokeStyle = alpha(p.trim, 0.36);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-10, 8);
    ctx.quadraticCurveTo(-13, -8, -5, -22);
    ctx.moveTo(10, 8);
    ctx.quadraticCurveTo(12, -8, 5, -22);
    ctx.stroke();
    // hollow face
    fillEllipse(ctx, 0, -9, 7.6, 9.6, 'rgba(5,4,10,0.97)');
    // burning violet eyes
    fillEllipse(ctx, -3, -10.4, 1.9, 1.2, '#e8d8ff', 0.32);
    fillEllipse(ctx, 3, -10.4, 1.9, 1.2, '#e8d8ff', -0.32);
    bakedGlow(ctx, 0, -10, 16, '#d9c2ff', 0.72);
    // crown of bone shards
    for (let i = -2; i <= 2; i++) {
      fillPoly(ctx, [i * 4 - 1.8, -24, i * 4 + 1.8, -24, i * 4.6, -32 - Math.abs(i) * -2], p.bone);
    }
    // rib-bone necklace
    ctx.strokeStyle = alpha(p.bone, 0.85);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-9, 4);
    ctx.quadraticCurveTo(0, 12, 9, 4);
    ctx.stroke();
    for (let i = -2; i <= 2; i++) fillEllipse(ctx, i * 3.6, 8.4 + Math.abs(i) * -0.8 + 1.8, 1.2, 2.2, p.bone, 0.1);
    ctx.restore();
    // skeletal hands / gauntlets (front)
    for (const s of [-1, 1]) {
      ctx.strokeStyle = p.boneShade;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(s * 12, -2 + i * 2.4);
        ctx.quadraticCurveTo(s * (18 + i), 0 + i * 2.2, s * (20 + i * 0.6), 5 + i * 2.4);
        ctx.stroke();
      }
    }
    // the great scythe, sweeping over the top
    ctx.save();
    ctx.translate(8, -46);
    // shaft
    ctx.strokeStyle = '#1a1620';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, 22);
    ctx.lineTo(4, -22);
    ctx.quadraticCurveTo(4, -30, 10, -32);
    ctx.stroke();
    ctx.strokeStyle = p.woodHi;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0.8, 20);
    ctx.lineTo(2.8, -22);
    ctx.stroke();
    // blade: huge crescent sweeping left
    const blade = [8, -36, -6, -44, -26, -42, -43, -30, -50, -12, -44, -24, -32, -33, -16, -35, 0, -30, 6, -27];
    bakedGlow(ctx, -20, -34, 40, p.flame, 0.34);
    fillPoly(ctx, blade, linearGrad(ctx, -50, -42, 8, -20, [
      [0, '#f6efff'],
      [0.32, p.flame],
      [0.68, p.flameDeep],
      [1, '#271b4f'],
    ]));
    ctx.strokeStyle = 'rgba(8,6,16,0.9)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = alpha('#ffffff', 0.85);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-48, -14);
    ctx.quadraticCurveTo(-34, -36, -8, -40);
    ctx.stroke();
    // rune along the blade
    runeGlyph(ctx, -26, -34, 4.2, alpha('#2a1d52', 0.8), 'moon');
    ctx.restore();
    // ghost lantern hanging from the other fork
    ctx.strokeStyle = '#a8996e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(24, -42);
    ctx.lineTo(24, -32);
    ctx.stroke();
    bakedGlow(ctx, 24, -28, 17, '#b9f2ff', 0.82);
    fillPoly(ctx, [24, -36, 29, -31, 26, -24, 22, -24, 19, -31], '#c6f4ff');
    fillPoly(ctx, [24, -34, 26.6, -30.6, 24.6, -26.4, 22.4, -28.6], '#ffffff');
    ctx.strokeStyle = '#2a2634';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(24, -36, 3.4, Math.PI, TAU);
    ctx.stroke();
    // cauldron with pale brew
    cauldron(ctx, 15, 15, 11.6, p, false);
    // soul wisps
    for (const [wx, wy, wr] of [[-30, -14, 2.2], [30, -8, 1.8], [-24, 4, 1.6], [34, 8, 1.4]] as Array<[number, number, number]>) {
      bakedGlow(ctx, wx, wy, 12, '#c6f4ff', 0.65);
      fillEllipse(ctx, wx, wy, wr, wr * 1.3, '#e4fbff');
      fillEllipse(ctx, wx + 2, wy + 3, wr * 0.7, wr * 0.9, alpha('#c6f4ff', 0.45));
    }
    hangingCharm(ctx, -18, -36, 10, p, 'bone');
    softBlob(ctx, 0, -8, 40, 34, '#8b6bff', 0.13);
    return;
  }

  // ---- Core tiers ---------------------------------------------------
  if (lvl >= 3) {
    // huge twisted effigy, three skulls, antlers, cauldron, witch
    gnarledTrunk(ctx, 1, 9, -60, 12.5, p, 1, 2);
    // antler tips with charms
    hangingCharm(ctx, -27, -60, 15, p, 'gem');
    hangingCharm(ctx, 29, -58, 13, p, 'bone');
    hangingCharm(ctx, -17, -52, 12, p, 'skull');
    // skulls mounted on the trunk
    skull(ctx, 1, -47, 7.4, p.bone, p.boneShade, -0.08);
    skull(ctx, -8, -34, 5.6, p.bone, p.boneShade, 0.2);
    skull(ctx, 10, -27, 5.2, p.bone, p.boneShade, -0.2);
    // iron cage hanging right
    ctx.strokeStyle = '#6c6376';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(21, -42);
    ctx.lineTo(21, -36);
    ctx.stroke();
    fillPoly(ctx, [16, -36, 26, -36, 24.4, -27, 17.6, -27], alpha(p.robeLo, 0.9));
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(16.8 + i * 2.8, -36);
      ctx.lineTo(17.6 + i * 2.4, -27);
      ctx.stroke();
    }
    ctx.strokeStyle = '#9a8e9e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(21, -36, 5, 1.6, 0, 0, TAU);
    ctx.stroke();
    // cauldron
    cauldron(ctx, 15, 14, 12.6, p, false);
    // witch
    hexWitch(ctx, -20, 9, 1.02, p);
    // candles
    candle(ctx, 30, 15, 8, p.flame);
    candle(ctx, -31, 18, 6, p.flame);
    candle(ctx, 26, 20, 5, p.flame);
    // mushrooms
    mushroom(ctx, -29, 17, 5.2, '#b48cff', '#f0e2ff', '#d8cfb8');
    // banner rag on trunk
    cloth(ctx, [-13, -13, -3, -11, -4, -1, -7, 3, -9, -1, -14, -2], p.clothA, p.clothB, p.trim);
    runeGlyph(ctx, -8.4, -6, 2.8, alpha(p.trim, 0.9), 'eye');
    softBlob(ctx, 0, -10, 42, 32, p.groundGlow, 0.12);
  } else if (lvl === 2) {
    gnarledTrunk(ctx, 0, 9, -50, 9.5, p, 0, 2);
    hangingCharm(ctx, -20, -47, 13, p, 'gem');
    hangingCharm(ctx, 20, -46, 11, p, 'bone');
    skull(ctx, 1, -37, 6.2, p.bone, p.boneShade, 0.06);
    skull(ctx, 9, -22, 4.6, p.bone, p.boneShade, -0.2);
    // hanging cage
    ctx.strokeStyle = '#6c6376';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-15, -34);
    ctx.lineTo(-15, -28);
    ctx.stroke();
    fillPoly(ctx, [-19, -28, -11, -28, -12.4, -20, -17.6, -20], alpha(p.robeLo, 0.9));
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-18.4 + i * 2.6, -28);
      ctx.lineTo(-17.8 + i * 2.2, -20);
      ctx.stroke();
    }
    cauldron(ctx, 14, 13, 11.2, p, false);
    hexWitch(ctx, -19, 9, 0.9, p);
    candle(ctx, 29, 16, 7, p.flame);
    candle(ctx, -29, 18, 5, p.flame);
    mushroom(ctx, 28, 20, 4.6, '#c7a0ff', '#f4e8ff', '#d8cfb8');
    cloth(ctx, [-11, -12, -3, -10, -4, 0, -7, 3, -9, 0, -12, -1], p.clothA, p.clothB, p.trim);
    softBlob(ctx, 0, -10, 40, 30, p.groundGlow, 0.1);
  } else {
    // Tier 1: crooked post, hanging lantern-charm, skull & small cauldron
    gnarledTrunk(ctx, -3, 8, -42, 6.4, p, -2.4, 1);
    // crossbar
    ctx.strokeStyle = p.woodDark;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-17, -35);
    ctx.quadraticCurveTo(-2, -38, 13, -34);
    ctx.stroke();
    ctx.strokeStyle = p.woodHi;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-16, -36.4);
    ctx.quadraticCurveTo(-2, -39.4, 12, -35.4);
    ctx.stroke();
    hangingCharm(ctx, -15, -36, 9, p, 'gem');
    hangingCharm(ctx, 12, -35, 8, p, 'bone');
    skull(ctx, -3, -29, 5.8, p.bone, p.boneShade, -0.06);
    // cloth rag
    cloth(ctx, [-8, -24, 2, -23, 1, -13, -2, -10, -4, -13, -8, -14], p.clothA, p.clothB, p.trim);
    runeGlyph(ctx, -3, -19, 2.4, alpha(p.trim, 0.9), 'eye');
    // little cauldron
    cauldron(ctx, 14, 13, 9, p, false);
    candle(ctx, -21, 17, 6, p.flame);
    candle(ctx, 28, 16, 5, p.flame);
    mushroom(ctx, -25, 18, 4.6, '#b48cff', '#f0e2ff', '#d8cfb8');
    mushroom(ctx, 29, 20, 3.6, '#9fe870', '#f0ffc2', '#d8cfb8');
    softBlob(ctx, 0, -8, 36, 28, p.groundGlow, 0.09);
  }
  void cloth;
  void runeGlyph;
}

/* ------------------------------------------------------------------ */
/* Head — floating hex flame                                           */
/* ------------------------------------------------------------------ */

function drawHead(ctx: CanvasRenderingContext2D, tier: TierKey): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  const p = hexPal(tier);
  const s = lvl === 1 ? 0.88 : lvl === 2 ? 0.96 : 1.04;

  ctx.save();
  ctx.scale(s, s);

  // trailing wisps
  fillPoly(
    ctx,
    [-30, 0, -22, -5, -12, -6.6, -3, -5.2, 3, -3, 3, 3, -3, 5.4, -12, 6.8, -22, 5, -30, 1, -24, 0],
    linearGrad(ctx, -30, 0, 4, 0, [
      [0, alpha(p.flameDeep, 0)],
      [0.45, alpha(p.flameDeep, 0.55)],
      [1, alpha(p.flame, 0.8)],
    ]),
  );
  fillPoly(
    ctx,
    [-24, 0, -15, -3, -6, -3.4, 0, -2, 0, 2, -6, 3.6, -15, 3.4, -24, 0.8],
    alpha(p.flame, 0.4),
  );
  bakedGlow(ctx, 2, 0, 30, p.flame, 0.8);

  // rune ring orbiting the flame
  ctx.save();
  ctx.translate(2, 0);
  ctx.rotate(-0.16);
  ctx.strokeStyle = alpha(p.trim, 0.78);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 10.6, 0, 0.25, Math.PI * 1.5);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = 0.6 + i * 1.2;
    runeGlyph(ctx, Math.cos(a) * 16.2, Math.sin(a) * 10, 1.7, alpha(p.trim, 0.9), i % 2 ? 'diamond' : 'star');
  }
  ctx.restore();

  // main flame body (teardrop licking forward)
  fillPoly(
    ctx,
    [-12, 0.4, -7, -6.4, 0, -8.6, 6, -7, 11, -3.4, 15, 0, 11, 3.4, 6, 7, 0, 8.6, -7, 6.4],
    linearGrad(ctx, -12, 0, 14, 0, [
      [0, alpha(p.flameDeep, 0.6)],
      [0.5, p.flame],
      [1, p.flameHi],
    ]),
  );
  // inner core
  fillPoly(ctx, [-5, 0.4, -1, -4.2, 5, -4.6, 10.4, -1.4, 12, 0, 9.4, 2.2, 4, 4.2, -1, 3.8], linearGrad(ctx, -5, 0, 12, 0, [
    [0, p.flame],
    [0.55, p.flameHi],
    [1, '#ffffff'],
  ]));
  fillEllipse(ctx, 3, -0.6, 4, 2.8, 'rgba(255,255,255,0.92)');
  // wispy tongues
  fillPoly(ctx, [2, -7, 5, -14, 8, -9, 12, -8], alpha(p.flame, 0.8));
  fillPoly(ctx, [-1, 7, 2, 13, 5, 8.4, 9, 6.4], alpha(p.flame, 0.7));

  if (A) {
    // plague: flies & spores around the green flame
    for (const [fx, fy] of [[17, -10], [-9, -13], [20, 9], [-16, 9], [8, -17]] as Array<[number, number]>) {
      fillEllipse(ctx, fx, fy, 1.3, 1.9, '#10200f');
      fillEllipse(ctx, fx - 2, fy - 1.6, 2.2, 1, alpha('#e6f5c8', 0.7), -0.5);
      fillEllipse(ctx, fx + 2, fy - 1.6, 2.2, 1, alpha('#e6f5c8', 0.7), 0.5);
    }
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1;
      fillEllipse(ctx, Math.cos(a) * 20, Math.sin(a) * 11, 1.6, 1.6, alpha('#e4ff9a', 0.75));
    }
  } else if (B) {
    // soulreaper: pale ghost flame with a tiny crescent glint & drifting souls
    for (const [fx, fy] of [[20, -9], [-15, -10], [16, 11], [-19, 7]] as Array<[number, number]>) {
      bakedGlow(ctx, fx, fy, 10, '#c6f4ff', 0.62);
      fillEllipse(ctx, fx, fy, 1.8, 2.3, '#e6fbff');
      fillEllipse(ctx, fx + 2, fy + 2.4, 1.2, 1.6, alpha('#c6f4ff', 0.45));
    }
    ctx.strokeStyle = alpha('#e6fbff', 0.9);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(5, 0, 13, -0.7, 0.7);
    ctx.stroke();
  } else {
    // drifting embers
    for (const [fx, fy] of [[18, -10], [-14, -8], [15, 10], [-18, 7], [4, -14]] as Array<[number, number]>) {
      bakedGlow(ctx, fx, fy, 7, p.flame, 0.66);
      fillEllipse(ctx, fx, fy, 1.3, 1.3, p.flameHi);
    }
    if (lvl >= 3) {
      // small second flame tongue
      fillPoly(ctx, [-10, -6, -15, -13, -7, -10, -2, -8], alpha(p.flame, 0.72));
    }
  }

  // eye-like sparks in the heart
  fillEllipse(ctx, 0.4, -1.2, 1.1, 1.8, alpha(p.robeLo, 0.8));
  fillEllipse(ctx, 3.6, -1.2, 1.1, 1.8, alpha(p.robeLo, 0.8));
  sparkle(ctx, 2, 0, 6, 0.2, 0.2);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();

  ctx.restore();
}

export const hexArt: FamilyArt = {
  pivot: {
    1: { x: -3, y: -52 },
    2: { x: 0, y: -62 },
    3: { x: 1, y: -76 },
    '4a': { x: -4, y: -80 },
    '4b': { x: 6, y: -72 },
  },
  headMode: 'aim',
  drawBase,
  drawHead,
};
