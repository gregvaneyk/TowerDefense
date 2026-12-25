/**
 * Enemy sprites — ten original undead silhouettes facing +X.
 *
 * Each is drawn once to a square offscreen canvas (around 2× world resolution)
 * and then blitted, rotated to the enemy's facing, with bob/lean/bob-scale
 * animation and cached tinted copies for statuses.
 */
import type { EnemyType } from '../game/types';
import { ENEMIES } from '../game/data';
import { alpha, mixHex } from './palette';
import { fillEllipse, fillPoly, linearGrad, polygon, rr, sparkle, TAU, makeCanvas } from './geom';
import { ST, bakedGlow } from './towers/prims';

export type EnemyStatusTint = 'slow' | 'burn' | 'poison' | 'curse' | 'stun' | 'enrage';

const TINT: Record<EnemyStatusTint, string> = {
  slow: '#7fd8ff',
  burn: '#ff8a3c',
  poison: '#8fe65a',
  curse: '#b46cff',
  stun: '#fff0a8',
  enrage: '#ff4d4d',
};

export interface EnemySprite {
  type: EnemyType;
  canvas: HTMLCanvasElement;
  /** World-space square size of the sprite (draw dest = x-ext/2 .. x+ext/2). */
  extent: number;
  radius: number;
}

const SPRITE_SCALE = 2.25;
const cache = new Map<EnemyType, EnemySprite>();
const tintCache = new Map<string, HTMLCanvasElement>();

function spriteExtent(type: EnemyType): number {
  const s = ENEMIES[type].size;
  return Math.ceil(s * 3.0);
}

/* ------------------------------------------------------------------ */
/* Drawing helpers                                                     */
/* ------------------------------------------------------------------ */

const soft = (ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, a: number): void => {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, alpha(color, a));
  g.addColorStop(0.55, alpha(color, a * 0.55));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
};

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0): void {
  fillEllipse(ctx, x, y, rx, ry, fill, rot);
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a = 0.7): void {
  bakedGlow(ctx, x, y, r, color, a);
}

function outline(ctx: CanvasRenderingContext2D, pts: number[], color = 'rgba(4,6,12,0.82)', lw = 1.4): void {
  polygon(ctx, pts);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
}

/* ------------------------------------------------------------------ */
/* Thrall                                                              */
/* ------------------------------------------------------------------ */

function drawThrall(ctx: CanvasRenderingContext2D, s: number): void {
  const k = s / 30;
  ctx.scale(k, k);
  // ragged cloak trailing behind
  fillPoly(ctx, [-27, 0, -22, -8, -14, -12, -5, -10, 2, -8, 3, 8, -5, 10, -14, 12, -22, 8, -25, 13, -29, 5], linearGrad(ctx, -28, 0, 4, 0, [
    [0, '#1a2534'],
    [0.5, '#2c3c50'],
    [1, '#3f5268'],
  ]));
  outline(ctx, [-27, 0, -22, -8, -14, -12, -5, -10, 2, -8, 3, 8, -5, 10, -14, 12, -22, 8, -25, 13, -29, 5], 'rgba(4,7,12,0.7)', 1);
  // tattered cloth strips
  fillPoly(ctx, [-24, 4, -33, 7, -25, 8, -30, 13, -20, 9], '#1d2838');
  fillPoly(ctx, [-20, -9, -29, -13, -22, -8, -26, -5, -18, -6], '#263547');
  // torso armour
  ellipse(ctx, -1, 0, 11, 12, linearGrad(ctx, -10, -12, 10, 12, [
    [0, '#92a8be'],
    [0.4, '#5c7087'],
    [1, '#28374a'],
  ]));
  // breastplate ridge
  ctx.strokeStyle = 'rgba(230,244,255,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-6, -7);
  ctx.quadraticCurveTo(-1, -2, -2, 7);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(8,12,20,0.65)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-2, -9);
  ctx.lineTo(-2, 9);
  ctx.stroke();
  // shoulder pauldrons
  for (const sy of [-1, 1]) {
    ellipse(ctx, -3, sy * 11, 6.6, 5.6, linearGrad(ctx, -9, sy * 11 - 5, 3, sy * 11 + 5, [
      [0, '#b3c6da'],
      [0.45, '#667b93'],
      [1, '#253346'],
    ]), sy * 0.3);
    ellipse(ctx, -4.4, sy * 11.6, 3, 2, 'rgba(230,244,255,0.42)', sy * 0.3);
    // rust
    ellipse(ctx, -2, sy * 13, 1.8, 1.2, 'rgba(160,96,60,0.6)');
  }
  // rusty helm
  ellipse(ctx, 9, 0, 7.6, 7.4, linearGrad(ctx, 2, -7, 15, 7, [
    [0, '#d8e7f5'],
    [0.4, '#8aa0b8'],
    [1, '#2e3f54'],
  ]));
  // nasal & crest
  ctx.strokeStyle = '#1b2736';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(13, -2.6);
  ctx.lineTo(16.4, 0);
  ctx.lineTo(13, 2.6);
  ctx.stroke();
  fillPoly(ctx, [5, -6, 8, -11, 9, -6], '#8c4f42');
  ctx.fillStyle = 'rgba(232,245,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(7.4, -3.2, 3, 1.4, -0.4, 0, TAU);
  ctx.fill();
  // glowing eyes
  ellipse(ctx, 13, -2.6, 1.25, 1.05, '#b9f2ff');
  ellipse(ctx, 13, 2.6, 1.25, 1.05, '#b9f2ff');
  glow(ctx, 13, 0, 8, '#8fe4ff', 0.55);
  // round shield on the right flank
  ellipse(ctx, 0, 12.6, 8.4, 9.2, '#3a2b22');
  ellipse(ctx, 0, 12.4, 7.2, 8, linearGrad(ctx, -6, 6, 7, 19, [
    [0, '#8a6a4c'],
    [0.5, '#5a4130'],
    [1, '#2c1f18'],
  ]));
  ctx.strokeStyle = '#8d99a8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 12.4, 7, 7.8, 0, 0, TAU);
  ctx.stroke();
  ellipse(ctx, 0, 12.4, 2.4, 2.6, '#9caabb');
  ellipse(ctx, -0.8, 11.6, 1, 1, '#e8f2fb');
  // notched sword, extended forward from the off-hand
  fillPoly(ctx, [3, -13, 22, -15.5, 29, -13.6, 23, -12.2, 4, -10.6], linearGrad(ctx, 3, -15, 27, -11, [
    [0, '#f0f8ff'],
    [0.45, '#9db1c5'],
    [1, '#42566c'],
  ]));
  outline(ctx, [3, -13, 22, -15.5, 29, -13.6, 23, -12.2, 4, -10.6], 'rgba(8,12,20,0.8)', 1);
  ctx.strokeStyle = '#d5b276';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, -14.6);
  ctx.lineTo(5, -9.4);
  ctx.stroke();
  // off-hand grip
  ellipse(ctx, 3.4, -11.6, 2.4, 2.4, '#4f6378');
  ellipse(ctx, 3, -12.2, 1.2, 1.2, '#b9c8d8');
  // scuffs
  ctx.strokeStyle = 'rgba(8,12,20,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(1, -4);
  ctx.lineTo(4, -1);
  ctx.lineTo(2, 2);
  ctx.stroke();
}

/* ------------------------------------------------------------------ */
/* Ghoul                                                               */
/* ------------------------------------------------------------------ */

function drawGhoul(ctx: CanvasRenderingContext2D, s: number): void {
  const k = s / 26;
  ctx.scale(k, k);
  // whip tail
  ctx.strokeStyle = '#5f6a52';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-13, 1);
  ctx.bezierCurveTo(-23, -3, -25, -10, -31, -9);
  ctx.stroke();
  ctx.strokeStyle = '#a4ad86';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-13, 0);
  ctx.bezierCurveTo(-23, -4, -25, -11, -30, -10);
  ctx.stroke();

  // haunches
  for (const sy of [-1, 1]) {
    fillPoly(ctx, [-11, sy * 6, -19, sy * 11, -22, sy * 8, -17, sy * 4, -7, sy * 3], sy === 1 ? '#76805f' : '#8e9872');
    ellipse(ctx, -19, sy * 9.4, 3.4, 2, '#c9c9a6');
  }
  // hunched body
  ellipse(ctx, -3, 0, 14.5, 10, linearGrad(ctx, -14, -10, 8, 10, [
    [0, '#d2d6b4'],
    [0.38, '#9aa480'],
    [0.8, '#5c684f'],
    [1, '#333c2d'],
  ]));
  // exposed spine ridge
  for (let i = 0; i < 5; i++) {
    const bx = -12 + i * 4.6;
    fillPoly(ctx, [bx - 2.4, -3.2 + i * 0.3, bx, -9.4, bx + 2.6, -3.4], i % 2 ? '#f0ead2' : '#dcd6ba');
    outline(ctx, [bx - 2.4, -3.2 + i * 0.3, bx, -9.4, bx + 2.6, -3.4], 'rgba(40,36,28,0.7)', 0.8);
  }
  // ribs
  ctx.strokeStyle = 'rgba(240,234,210,0.75)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(-4 + i * 4.4, 1, 5.4, -1.2, 1.1);
    ctx.stroke();
  }
  // mottled wounds
  ellipse(ctx, -6, 4, 3.2, 2, 'rgba(92,40,42,0.55)', 0.4);
  ellipse(ctx, -1, -4, 2, 1.4, 'rgba(92,40,42,0.4)', 0.3);

  // long forearms reaching forward
  for (const sy of [-1, 1]) {
    const w = sy === 1 ? 0.9 : 1;
    ctx.strokeStyle = '#4e5a43';
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, sy * 7.4);
    ctx.quadraticCurveTo(12, sy * 12, 18.5, sy * 8.6 * w);
    ctx.stroke();
    ctx.strokeStyle = '#b8bf98';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(2, sy * 7);
    ctx.quadraticCurveTo(12, sy * 11.4, 18.4, sy * 8.4 * w);
    ctx.stroke();
    // three talons
    for (let i = 0; i < 3; i++) {
      const baseY = sy * (7.2 * w + i * 1.5);
      fillPoly(ctx, [18, baseY - 1.2, 27.6 - i * 0.6, baseY + (i - 1) * 2.6, 20.4, baseY + 1.3], linearGrad(ctx, 18, baseY, 28, baseY + 2, [
        [0, '#f4efd8'],
        [0.6, '#cfc7a8'],
        [1, '#8d876c'],
      ]));
      outline(ctx, [18, baseY - 1.2, 27.6 - i * 0.6, baseY + (i - 1) * 2.6, 20.4, baseY + 1.3], 'rgba(34,30,22,0.7)', 0.7);
    }
  }
  // head with snarling jaw
  ellipse(ctx, 11, 0, 6.8, 6, linearGrad(ctx, 5, -6, 17, 6, [
    [0, '#e3dfbf'],
    [0.5, '#b3b48c'],
    [1, '#646a50'],
  ]));
  // jaw
  fillPoly(ctx, [13, 3.4, 22.4, 2.2, 21, 5.6, 15, 6.4], '#d6d0ae');
  // teeth
  for (let i = 0; i < 4; i++) fillPoly(ctx, [15 + i * 2.1, 2.4, 16.2 + i * 2.1, 5.4, 17.2 + i * 2.1, 2.4], '#fffbea');
  fillPoly(ctx, [16, 1.2, 21.8, 0.4, 21, 2.4, 16.6, 2.8], '#5e1c22');
  // ears / horn tufts
  fillPoly(ctx, [7, -5, 1.4, -10.4, 9, -6.8], '#7b8464');
  fillPoly(ctx, [7, 5, 1.4, 10.4, 9, 6.8], '#7b8464');
  // burning eyes
  ellipse(ctx, 14, -2.6, 1.7, 1.25, '#f4ff86');
  ellipse(ctx, 14, 2.6, 1.7, 1.25, '#f4ff86');
  ellipse(ctx, 14.5, -2.6, 0.7, 0.6, '#ffffff');
  ellipse(ctx, 14.5, 2.6, 0.7, 0.6, '#ffffff');
  glow(ctx, 14, 0, 9, '#d8ff70', 0.5);
}

/* ------------------------------------------------------------------ */
/* Acolyte                                                             */
/* ------------------------------------------------------------------ */

function drawAcolyte(ctx: CanvasRenderingContext2D, s: number): void {
  const k = s / 32;
  ctx.scale(k, k);
  // trailing robe
  fillPoly(
    ctx,
    [-26, 0, -21, -8, -12, -13, -2, -11, 5, -8, 7, 0, 5, 8, -2, 11, -12, 13, -21, 8],
    linearGrad(ctx, -24, 0, 8, 0, [
      [0, '#0c2626'],
      [0.45, '#194543'],
      [0.8, '#2b6b62'],
      [1, '#3f8d7c'],
    ]),
  );
  outline(ctx, [-26, 0, -21, -8, -12, -13, -2, -11, 5, -8, 7, 0, 5, 8, -2, 11, -12, 13, -21, 8], 'rgba(3,8,8,0.85)', 1.1);
  // robe folds & jade trim
  ctx.strokeStyle = 'rgba(126,224,184,0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-22, -4);
  ctx.quadraticCurveTo(-12, -8, -2, -5);
  ctx.moveTo(-23, 4);
  ctx.quadraticCurveTo(-11, 8, 0, 5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(8,20,20,0.7)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-14, -10);
  ctx.quadraticCurveTo(-17, 0, -14, 10);
  ctx.moveTo(-6, -10);
  ctx.quadraticCurveTo(-8, 0, -6, 10);
  ctx.stroke();
  // ragged hem
  for (let i = 0; i < 4; i++) fillPoly(ctx, [-24 + i * 5, 3, -27 + i * 5, 11 + (i % 2) * 2, -20 + i * 5, 7], '#0e2b2b');

  // sleeves reaching forward
  for (const sy of [-1, 1]) {
    fillPoly(ctx, [1, sy * 7, 10, sy * 13, 19, sy * 11, 21, sy * 5.4, 13, sy * 5, 6, sy * 2.6], linearGrad(ctx, 2, sy * 12, 20, sy * 5, [
      [0, '#2e6f63'],
      [0.6, '#1c4a44'],
      [1, '#0c2828'],
    ]));
    outline(ctx, [1, sy * 7, 10, sy * 13, 19, sy * 11, 21, sy * 5.4, 13, sy * 5, 6, sy * 2.6], 'rgba(4,10,10,0.8)', 1);
    // jade cuff
    ctx.strokeStyle = '#7ee0b8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(19.4, sy * 11.2);
    ctx.lineTo(21.2, sy * 5.6);
    ctx.stroke();
    // pale hand
    ellipse(ctx, 22.4, sy * 7, 2.8, 2.4, '#b9d6c6');
  }

  // cowl / hood
  ellipse(ctx, 3, 0, 9.4, 10, linearGrad(ctx, -6, -10, 12, 10, [
    [0, '#3f8d7c'],
    [0.45, '#245c54'],
    [1, '#0d2c2c'],
  ]));
  fillPoly(ctx, [-2, -7, -8, -12, -2, -9.4, -4, -4], '#245c54');
  fillPoly(ctx, [-2, 7, -8, 12, -2, 9.4, -4, 4], '#245c54');
  // face void
  ellipse(ctx, 8.6, 0, 5.6, 6.4, 'rgba(6,14,15,0.96)');
  // luminous eyes
  ellipse(ctx, 11, -2.5, 1.2, 1.5, '#a8ffd6');
  ellipse(ctx, 11, 2.5, 1.2, 1.5, '#a8ffd6');
  glow(ctx, 11, 0, 10, '#7ee0b8', 0.62);
  // gold circlet
  ctx.strokeStyle = '#f2c978';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(3, -8.6);
  ctx.quadraticCurveTo(8, -10.6, 12, -6.4);
  ctx.stroke();
  ellipse(ctx, 8, -9.4, 1.5, 1.5, '#ffe9b4');

  // staff with jade lantern
  ctx.strokeStyle = '#1a1512';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(8, 11);
  ctx.quadraticCurveTo(18, 12.4, 28, 8.6);
  ctx.stroke();
  ctx.strokeStyle = '#8a6a42';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(8, 10);
  ctx.quadraticCurveTo(18, 11.4, 27.6, 7.8);
  ctx.stroke();
  // lantern head (crescent cradle + orb)
  ctx.strokeStyle = '#2a2520';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(30.6, 7.6, 5.8, 0.5, Math.PI * 1.55);
  ctx.stroke();
  glow(ctx, 30.6, 7.2, 17, '#7ee0b8', 0.85);
  ellipse(ctx, 30.6, 7.2, 4.4, 4.4, '#9ff2d2');
  ellipse(ctx, 29.8, 6.2, 2, 1.8, '#ffffff');
  sparkle(ctx, 30.6, 7.2, 5.6, 0.3, 0.26);
  ctx.fillStyle = 'rgba(240,255,246,0.9)';
  ctx.fill();

  // blessing halo arc behind
  ctx.strokeStyle = 'rgba(126,224,184,0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(3, 0, 15, 15.5, 0, Math.PI * 0.7, Math.PI * 1.32);
  ctx.stroke();
  // incense motes
  for (const [mx, my] of [[-12, -14], [-20, 8], [-5, 15], [16, -14]] as Array<[number, number]>) {
    ellipse(ctx, mx, my, 1.2, 1.2, alpha('#a8ffd6', 0.8));
    glow(ctx, mx, my, 6, '#7ee0b8', 0.5);
  }
}

/* ------------------------------------------------------------------ */
/* Bone Golem                                                          */
/* ------------------------------------------------------------------ */

function drawGolem(ctx: CanvasRenderingContext2D, s: number): void {
  const k = s / 42;
  ctx.scale(k, k);
  // shadowy back slab
  ellipse(ctx, -7, 0, 23, 23, '#151b1f');
  // back ribs
  for (let i = 0; i < 3; i++) {
    const bx = -20 + i * 5.4;
    fillPoly(ctx, [bx - 2, -9, bx + 1.4, -15, bx + 4, -9], '#ded8c0');
    fillPoly(ctx, [bx - 2, 9, bx + 1.4, 15, bx + 4, 9], '#b9b29b');
  }
  // torso: stone & bone mass
  ellipse(ctx, -1, 0, 20, 20.4, linearGrad(ctx, -18, -20, 16, 20, [
    [0, '#c9c3ae'],
    [0.32, '#8f9184'],
    [0.68, '#565c54'],
    [1, '#232b2a'],
  ]));
  // chest plates
  fillPoly(ctx, [-8, -14, 8, -12, 11, -2, 2, 2, -11, -3], linearGrad(ctx, -8, -14, 8, 2, [
    [0, '#f0ead6'],
    [0.55, '#c1bca8'],
    [1, '#7b7d70'],
  ]));
  outline(ctx, [-8, -14, 8, -12, 11, -2, 2, 2, -11, -3], 'rgba(20,24,24,0.75)', 1);
  fillPoly(ctx, [-10, 4, 3, 3, 11, 6, 6, 14, -7, 13], linearGrad(ctx, -8, 4, 8, 14, [
    [0, '#a8a694'],
    [0.55, '#6e7267'],
    [1, '#343b37'],
  ]));
  outline(ctx, [-10, 4, 3, 3, 11, 6, 6, 14, -7, 13], 'rgba(20,24,24,0.75)', 1);
  // glowing fissures
  ctx.strokeStyle = 'rgba(160,236,255,0.85)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-4, -11);
  ctx.lineTo(1, -6);
  ctx.lineTo(-2, 0);
  ctx.lineTo(4, 4);
  ctx.stroke();
  glow(ctx, 0, -4, 16, '#8fe8ff', 0.4);

  // shoulders (boulder/bone pauldrons)
  for (const sy of [-1, 1]) {
    ellipse(ctx, -5, sy * 21, 12, 12.4, linearGrad(ctx, -15, sy * 21 - 12, 8, sy * 21 + 12, [
      [0, '#d6d0ba'],
      [0.42, '#8a8c7e'],
      [0.8, '#464e47'],
      [1, '#1a2120'],
    ]));
    // bone shoulder plate
    fillPoly(ctx, [-14, sy * 15, -3, sy * 16, 4, sy * 21, -1, sy * 28, -10, sy * 29, -16, sy * 23], sy === -1
      ? linearGrad(ctx, -14, -29, 2, -15, [[0, '#f5efd9'], [0.6, '#c6c0aa'], [1, '#7d7f71']])
      : linearGrad(ctx, -14, 15, 2, 29, [[0, '#e6e0c9'], [0.6, '#a5a390'], [1, '#5e6258']]));
    outline(ctx, [-14, sy * 15, -3, sy * 16, 4, sy * 21, -1, sy * 28, -10, sy * 29, -16, sy * 23], 'rgba(20,24,24,0.8)', 1.1);
    // spikes
    fillPoly(ctx, [-11, sy * 29, -15, sy * 37, -5, sy * 31], '#bfb9a4');
    ellipse(ctx, -7, sy * 20, 4, 3, 'rgba(160,236,255,0.28)', sy * 0.4);
    ellipse(ctx, -4, sy * 22, 1.2, 1.2, '#d8f4ff');
  }

  // arms & massive fists
  for (const sy of [-1, 1]) {
    fillPoly(ctx, [2, sy * 17, 14, sy * 22, 24, sy * 19, 22, sy * 11, 12, sy * 12], linearGrad(ctx, 4, sy * 22, 24, sy * 12, [
      [0, '#b4b19e'],
      [0.5, '#6b6f64'],
      [1, '#2c3330'],
    ]));
    outline(ctx, [2, sy * 17, 14, sy * 22, 24, sy * 19, 22, sy * 11, 12, sy * 12], 'rgba(16,20,20,0.8)', 1.1);
    ellipse(ctx, 25, sy * 15, 10.4, 10, linearGrad(ctx, 16, sy * 15 - 10, 34, sy * 15 + 10, [
      [0, '#e0dac4'],
      [0.42, '#a09e8c'],
      [0.8, '#51574f'],
      [1, '#202725'],
    ]));
    // knuckle plates
    for (let i = 0; i < 3; i++) {
      ellipse(ctx, 31.4, sy * (10.8 + i * 3.6), 4.2, 3.2, linearGrad(ctx, 27, sy * (10 + i * 3.6), 36, sy * (12 + i * 3.6), [
        [0, '#f6f0dc'],
        [0.6, '#c2bca7'],
        [1, '#7f8072'],
      ]), sy * 0.2);
      outline(ctx, [27.6, sy * (8.8 + i * 3.6), 34.6, sy * (9.6 + i * 3.6), 35.8, sy * (12.2 + i * 3.6), 31, sy * (13.4 + i * 3.6), 27.4, sy * (11.6 + i * 3.6)], 'rgba(20,24,24,0.72)', 0.9);
    }
    // cracks
    ctx.strokeStyle = 'rgba(30,34,32,0.7)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(20, sy * 14);
    ctx.lineTo(23, sy * 18);
    ctx.lineTo(21, sy * 22);
    ctx.stroke();
  }

  // small skull head, half-sunk between the shoulders
  ellipse(ctx, 12, 0, 8.6, 8, linearGrad(ctx, 4, -8, 20, 8, [
    [0, '#f6f0dc'],
    [0.45, '#cfc9b3'],
    [1, '#74766a'],
  ]));
  outline(ctx, [9, -7.4, 15, -8.6, 20, -5.4, 21.4, 0, 20, 5.4, 15, 8.6, 9, 7.4, 6, 3, 6, -3], 'rgba(20,24,24,0.8)', 1);
  // brow & sockets
  fillPoly(ctx, [6, -4.6, 19, -5.8, 20, -2.8, 7, -2.2], '#5e6258');
  fillPoly(ctx, [7, 2.2, 20, 2.8, 19, 5.8, 6, 4.6], '#5e6258');
  ellipse(ctx, 14, -1.6, 2.2, 1.5, '#111614');
  ellipse(ctx, 14, 1.6, 2.2, 1.5, '#111614');
  ellipse(ctx, 14.6, -1.6, 1.1, 1, '#ffd27a');
  ellipse(ctx, 14.6, 1.6, 1.1, 1, '#ffd27a');
  glow(ctx, 14.4, 0, 9, '#ffb866', 0.55);
  // jaw
  ctx.strokeStyle = 'rgba(30,34,32,0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(13, 5.4);
  ctx.lineTo(19, 4.6);
  ctx.stroke();
  // snow dusting on the upper shoulder
  soft(ctx, -8, -27, 9, 4, ST.snowHi, 0.7);
  soft(ctx, -12, 26, 7, 3.4, ST.snowLight, 0.5);
}

/* ------------------------------------------------------------------ */
/* Wraith                                                              */
/* ------------------------------------------------------------------ */

function drawWraith(ctx: CanvasRenderingContext2D, s: number): void {
  const k = s / 32;
  ctx.scale(k, k);
  // halo
  glow(ctx, -3, 0, 30, '#7fd8ff', 0.42);
  // trailing shroud ribbons
  fillPoly(ctx, [-38, -8, -28, -14, -18, -13, -8, -10, 2, -8, 4, 0, 2, 8, -8, 10, -18, 13, -28, 14, -38, 8, -30, 4, -36, 0], linearGrad(ctx, -38, 0, 4, 0, [
    [0, 'rgba(28,96,128,0)'],
    [0.34, 'rgba(42,130,165,0.55)'],
    [0.75, 'rgba(120,204,240,0.75)'],
    [1, 'rgba(170,232,255,0.85)'],
  ]));
  fillPoly(ctx, [-34, -3, -24, -8, -14, -6, -6, -4, -2, 0, -6, 4, -14, 6, -24, 8, -34, 3, -26, 0], linearGrad(ctx, -34, 0, -2, 0, [
    [0, 'rgba(150,220,250,0)'],
    [0.5, 'rgba(150,220,250,0.55)'],
    [1, 'rgba(210,246,255,0.8)'],
  ]));
  // split tail tendrils
  for (const sy of [-1, 1]) {
    ctx.strokeStyle = 'rgba(140,214,245,0.6)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, sy * 6);
    ctx.bezierCurveTo(-32, sy * 8, -30, sy * 18, -42, sy * 17);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(226,250,255,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-23, sy * 6);
    ctx.bezierCurveTo(-31, sy * 8, -30, sy * 17, -40, sy * 17);
    ctx.stroke();
  }
  // cloak body
  fillPoly(
    ctx,
    [-12, -13, -2, -15, 8, -12, 14, -6, 15, 0, 14, 6, 8, 12, -2, 15, -12, 13, -6, 6, -9, 0, -6, -6],
    linearGrad(ctx, -12, -15, 14, 15, [
      [0, '#0e3a55'],
      [0.4, '#195d80'],
      [0.72, '#3d9cc4'],
      [1, '#a5e4fa'],
    ]),
  );
  outline(ctx, [-12, -13, -2, -15, 8, -12, 14, -6, 15, 0, 14, 6, 8, 12, -2, 15, -12, 13, -6, 6, -9, 0, -6, -6], 'rgba(228,250,255,0.55)', 1);
  // ragged shoulder wisps
  fillPoly(ctx, [-6, -14, -12, -22, -2, -16, 4, -17, 2, -12], 'rgba(150,224,250,0.7)');
  fillPoly(ctx, [-6, 14, -12, 22, -2, 16, 4, 17, 2, 12], 'rgba(150,224,250,0.7)');

  // cowl
  ellipse(ctx, 3, 0, 10.4, 11, linearGrad(ctx, -6, -11, 13, 11, [
    [0, '#5cb6d8'],
    [0.42, '#22698c'],
    [0.8, '#0c3249'],
    [1, '#061b2a'],
  ]));
  fillPoly(ctx, [3, -10.4, -4, -15, 6, -12.4, 11, -6], '#103e59');
  fillPoly(ctx, [3, 10.4, -4, 15, 6, 12.4, 11, 6], '#103e59');
  // void face
  ellipse(ctx, 9, 0, 6.6, 7.6, 'rgba(3,12,20,0.97)');
  // blazing eyes
  ellipse(ctx, 11.6, -2.7, 1.7, 1.9, '#c8f6ff');
  ellipse(ctx, 11.6, 2.7, 1.7, 1.9, '#c8f6ff');
  ellipse(ctx, 12.2, -2.7, 0.8, 0.9, '#ffffff');
  ellipse(ctx, 12.2, 2.7, 0.8, 0.9, '#ffffff');
  glow(ctx, 11.8, 0, 13, '#9fe8ff', 0.8);
  // cowl rim
  ctx.strokeStyle = 'rgba(220,248,255,0.72)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(5, -10.4);
  ctx.quadraticCurveTo(13, -10.6, 14.4, -4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(5, 10.4);
  ctx.quadraticCurveTo(13, 10.6, 14.4, 4);
  ctx.stroke();

  // spectral claws
  for (const sy of [-1, 1]) {
    ctx.strokeStyle = 'rgba(150,222,250,0.85)';
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, sy * 9);
    ctx.quadraticCurveTo(14, sy * 13, 20, sy * 10);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      fillPoly(ctx, [20, sy * 10 + (i - 1) * 2.2, 28.4, sy * (11 + (i - 1) * 2.8), 21.6, sy * 10 + (i - 1) * 2.2 + 1.4], alpha('#d8f8ff', 0.88));
    }
  }
  // wispy motes
  for (const [mx, my, mr] of [[-20, -17, 1.8], [-30, 9, 1.4], [22, -16, 1.5], [18, 16, 1.2], [-8, 19, 1.4], [26, -5, 1.2]] as Array<[number, number, number]>) {
    ellipse(ctx, mx, my, mr, mr, alpha('#c8f6ff', 0.8));
    glow(ctx, mx, my, 6, '#8fe4ff', 0.5);
  }
}

/* ------------------------------------------------------------------ */
/* Dreadknight                                                         */
/* ------------------------------------------------------------------ */

function drawDreadknight(ctx: CanvasRenderingContext2D, s: number): void {
  const k = s / 40;
  ctx.scale(k, k);
  // trailing tattered cloak
  fillPoly(ctx, [-22, -9, -36, -15, -32, -8, -43, -7, -36, -2, -45, 2, -36, 5, -42, 12, -31, 9, -28, 15, -20, 8], linearGrad(ctx, -44, 0, -18, 0, [
    [0, '#3a1018'],
    [0.5, '#7a2630'],
    [1, '#b94a4a'],
  ]));
  outline(ctx, [-22, -9, -36, -15, -32, -8, -43, -7, -36, -2, -45, 2, -36, 5, -42, 12, -31, 9, -28, 15, -20, 8], 'rgba(10,6,10,0.8)', 1);
  // tail
  ctx.strokeStyle = '#191d26';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-27, -1);
  ctx.bezierCurveTo(-34, 2, -36, 10, -43, 10);
  ctx.stroke();
  ctx.strokeStyle = '#5a6372';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-28, -1.4);
  ctx.bezierCurveTo(-34, 1.4, -36, 9, -42, 9.6);
  ctx.stroke();

  // horse hooves peeking
  for (const [hx, hy] of [[-16, -9], [-16, 9], [8, -10], [8, 10]] as Array<[number, number]>) {
    ellipse(ctx, hx, hy, 4.2, 2.8, '#14161d', 0.25);
    ellipse(ctx, hx - 0.8, hy - 0.8, 2, 1.2, '#4b5260', 0.25);
  }
  // horse body and barding
  ellipse(ctx, -4, 0, 25, 10.4, linearGrad(ctx, -22, -10, 18, 10, [
    [0, '#3d4350'],
    [0.4, '#22262f'],
    [1, '#0c0e14'],
  ]));
  // crimson caparison with gold trim
  fillPoly(ctx, [-18, -10.6, 8, -10.2, 11, -2, 8, 8.6, -18, 10.6, -14, 3, -19, 0, -14, -3], linearGrad(ctx, -18, 0, 10, 0, [
    [0, '#6e222c'],
    [0.55, '#a63a42'],
    [1, '#d06a62'],
  ]));
  outline(ctx, [-18, -10.6, 8, -10.2, 11, -2, 8, 8.6, -18, 10.6, -14, 3, -19, 0, -14, -3], 'rgba(10,6,10,0.8)', 1);
  ctx.strokeStyle = '#d9b26c';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-16, -9.4);
  ctx.quadraticCurveTo(-3, -10.6, 7, -8.6);
  ctx.stroke();
  // rump plate
  ellipse(ctx, -17, 0, 7, 9.6, linearGrad(ctx, -24, -9, -10, 9, [
    [0, '#8a94a6'],
    [0.45, '#4b5464'],
    [1, '#1b202a'],
  ]));
  ellipse(ctx, -19, -2, 3, 4.6, 'rgba(226,240,255,0.22)');

  // horse neck & armoured head
  fillPoly(ctx, [10, -8, 23, -7, 30, -5, 35, 0, 30, 5, 23, 7, 10, 8, 7, 0], linearGrad(ctx, 10, -8, 34, 8, [
    [0, '#5c6474'],
    [0.4, '#2f3542'],
    [1, '#10131b'],
  ]));
  outline(ctx, [10, -8, 23, -7, 30, -5, 35, 0, 30, 5, 23, 7, 10, 8, 7, 0], 'rgba(8,10,16,0.85)', 1.1);
  // chanfron (steel face plate)
  fillPoly(ctx, [17, -6.6, 27, -5.6, 33.6, -2.6, 35.4, 0, 33.6, 2.6, 27, 5.6, 17, 6.6, 14.4, 0], linearGrad(ctx, 16, -6, 34, 6, [
    [0, '#e2edf9'],
    [0.4, '#8795aa'],
    [0.8, '#3b4557'],
    [1, '#1a1f2a'],
  ]));
  outline(ctx, [17, -6.6, 27, -5.6, 33.6, -2.6, 35.4, 0, 33.6, 2.6, 27, 5.6, 17, 6.6, 14.4, 0], 'rgba(8,10,16,0.85)', 1);
  // forehead horn & red eyes
  fillPoly(ctx, [24, -5.6, 28, -11.6, 29, -4.8], '#b8c3d3');
  fillPoly(ctx, [24, 5.6, 28, 11.6, 29, 4.8], '#b8c3d3');
  ellipse(ctx, 29, -2.8, 1.6, 1.3, '#ff7368');
  ellipse(ctx, 29, 2.8, 1.6, 1.3, '#ff7368');
  glow(ctx, 29, 0, 10, '#ff5a52', 0.62);
  // ears
  fillPoly(ctx, [22, -6.8, 18, -11.6, 25, -7.6], '#252a35');
  fillPoly(ctx, [22, 6.8, 18, 11.6, 25, 7.6], '#252a35');

  // saddle & rider
  ellipse(ctx, -3, 0, 14, 9.4, '#1a0f14');
  // rider legs
  for (const sy of [-1, 1]) {
    fillPoly(ctx, [-6, sy * 9, 2, sy * 13, 4, sy * 8], linearGrad(ctx, -6, sy * 9, 4, sy * 13, [
      [0, '#8b95a8'],
      [0.6, '#465062'],
      [1, '#1c222d'],
    ]));
    ellipse(ctx, 2, sy * 13, 3.4, 2.6, '#1b202b');
  }
  // rider torso plate
  ellipse(ctx, -2, 0, 11.4, 9.6, linearGrad(ctx, -12, -9, 9, 9, [
    [0, '#7c879a'],
    [0.42, '#3c4557'],
    [0.82, '#1b202b'],
    [1, '#0c0e15'],
  ]));
  // gold trim & ember rune
  ctx.strokeStyle = 'rgba(244,201,120,0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-8, -5);
  ctx.quadraticCurveTo(-2, 0, -8, 5);
  ctx.stroke();
  ellipse(ctx, 0, 0, 2.6, 2.8, '#d9b26c');
  ellipse(ctx, -0.4, -0.4, 1.2, 1.3, '#fff1c8');
  // pauldrons with spikes
  for (const sy of [-1, 1]) {
    ellipse(ctx, -4, sy * 12.4, 6.4, 5.8, linearGrad(ctx, -10, sy * 12 - 6, 2, sy * 12 + 6, [
      [0, '#aeb9cb'],
      [0.45, '#566074'],
      [1, '#1b212c'],
    ]));
    fillPoly(ctx, [-7, sy * 16, -12, sy * 21, -2.4, sy * 17], '#8e9aab');
    ellipse(ctx, -5.4, sy * 13, 2.6, 1.8, 'rgba(232,242,255,0.45)', sy * 0.3);
  }
  // horned helm
  ellipse(ctx, 5, 0, 7.4, 7, linearGrad(ctx, -2, -7, 12, 7, [
    [0, '#cfd9e7'],
    [0.42, '#6b7689'],
    [1, '#1d222d'],
  ]));
  // horns sweeping back and out
  fillPoly(ctx, [5, -6, -2, -14, -6, -11, 0, -7.4, 8, -6.4], linearGrad(ctx, -6, -14, 8, -6, [
    [0, '#e6edf6'],
    [0.5, '#8d7a66'],
    [1, '#3d2f26'],
  ]));
  fillPoly(ctx, [5, 6, -2, 14, -6, 11, 0, 7.4, 8, 6.4], linearGrad(ctx, -6, 14, 8, 6, [
    [0, '#b7a189'],
    [0.5, '#7a6555'],
    [1, '#2c211b'],
  ]));
  // visor & eyes
  ellipse(ctx, 10, 0, 3, 4.2, '#090b11');
  ellipse(ctx, 11, -1.8, 1.3, 1, '#ff6e62');
  ellipse(ctx, 11, 1.8, 1.3, 1, '#ff6e62');
  glow(ctx, 11, 0, 9, '#ff5a52', 0.6);
  // crimson plume
  fillPoly(ctx, [0, -5.4, -8, -8, -14, -6, -7, -3.6, 0, -2.4], '#b4434a');
  fillPoly(ctx, [0, 5.4, -8, 8, -14, 6, -7, 3.6, 0, 2.4], '#8f2f38');

  // lance, forward on the left
  ctx.strokeStyle = '#241e1b';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(43, -15.4);
  ctx.stroke();
  ctx.strokeStyle = '#b58b5c';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(43, -16.4);
  ctx.stroke();
  // lance head
  fillPoly(ctx, [40, -17.6, 52.6, -16.6, 47, -13.2, 40, -13], linearGrad(ctx, 40, -18, 53, -13, [
    [0, '#f6fbff'],
    [0.45, '#aab9cc'],
    [1, '#49576b'],
  ]));
  outline(ctx, [40, -17.6, 52.6, -16.6, 47, -13.2, 40, -13], 'rgba(8,10,16,0.85)', 0.9);
  // crimson pennant on the lance
  fillPoly(ctx, [28, -17, 41, -19.6, 37.6, -22.4, 41, -25.4, 28, -22.4], '#b4434a');
  outline(ctx, [28, -17, 41, -19.6, 37.6, -22.4, 41, -25.4, 28, -22.4], 'rgba(10,6,10,0.7)', 0.8);

  // round shield on the right
  ellipse(ctx, 4, 14, 8.6, 8, '#191d27');
  ellipse(ctx, 4, 13.6, 7.2, 6.6, linearGrad(ctx, -3, 7, 11, 20, [
    [0, '#c9d4e3'],
    [0.4, '#5c687c'],
    [1, '#202633'],
  ]));
  ctx.strokeStyle = '#d9b26c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(4, 13.6, 5.4, 4.8, 0, 0, TAU);
  ctx.stroke();
  ellipse(ctx, 4, 13.6, 2, 1.8, '#b4434a');
  ellipse(ctx, 3.4, 13, 0.8, 0.7, '#ffe0bc');
}

/* ------------------------------------------------------------------ */
/* The Gravewarden                                                     */
/* ------------------------------------------------------------------ */

function drawGravewarden(ctx: CanvasRenderingContext2D, s: number): void {
  const k = s / 58;
  ctx.scale(k, k);
  glow(ctx, -4, 0, 56, '#6fe0b8', 0.34);
  // tattered verdigris cloak
  fillPoly(ctx, [-28, -12, -46, -26, -40, -14, -56, -12, -44, -4, -58, 6, -44, 8, -50, 22, -36, 18, -34, 30, -22, 14, -10, 10, -10, -8], linearGrad(ctx, -56, 0, -8, 0, [
    [0, '#0a2a25'],
    [0.45, '#1c4e44'],
    [0.8, '#397d6b'],
    [1, '#74b69d'],
  ]));
  outline(ctx, [-28, -12, -46, -26, -40, -14, -56, -12, -44, -4, -58, 6, -44, 8, -50, 22, -36, 18, -34, 30, -22, 14, -10, 10, -10, -8], 'rgba(3,8,8,0.85)', 1.3);
  // chain trailing back
  ctx.strokeStyle = '#b8aa82';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([4.8, 3.2]);
  ctx.beginPath();
  ctx.moveTo(-26, -20);
  ctx.bezierCurveTo(-40, -12, -44, 12, -58, 16);
  ctx.stroke();
  ctx.setLineDash([]);

  // massive torso
  ellipse(ctx, 0, 0, 28, 27, linearGrad(ctx, -26, -26, 22, 28, [
    [0, '#93b9a6'],
    [0.3, '#4d7f70'],
    [0.66, '#234f47'],
    [1, '#0b2623'],
  ]));
  // bronze plate ribs
  for (let i = 0; i < 3; i++) {
    const bx = -14 + i * 9;
    ctx.strokeStyle = i % 2 ? 'rgba(218,190,124,0.8)' : 'rgba(140,170,155,0.7)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(bx, 0, 16 - i * 2, -1.05, 1.05);
    ctx.stroke();
  }
  // belly/chest core sigil
  glow(ctx, 6, 0, 22, '#7ef0c2', 0.72);
  ellipse(ctx, 6, 0, 8.4, 8.4, '#0d2a24');
  ctx.strokeStyle = '#9ff2cf';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(6, 0, 6.8, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(6, -5);
  ctx.lineTo(10.4, 0);
  ctx.lineTo(6, 5);
  ctx.lineTo(1.6, 0);
  ctx.closePath();
  ctx.stroke();
  ellipse(ctx, 6, 0, 1.8, 1.8, '#e8fff6');
  // cracks
  ctx.strokeStyle = 'rgba(160,255,220,0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-8, -12);
  ctx.lineTo(-2, -6);
  ctx.lineTo(-8, 2);
  ctx.moveTo(14, 14);
  ctx.lineTo(8, 18);
  ctx.lineTo(12, 22);
  ctx.stroke();

  // shoulder pauldrons with horns
  for (const sy of [-1, 1]) {
    ellipse(ctx, -5, sy * 28, 14.4, 13.4, linearGrad(ctx, -18, sy * 28 - 13, 10, sy * 28 + 13, [
      [0, '#b9d6c6'],
      [0.32, '#5b8d7e'],
      [0.72, '#244e47'],
      [1, '#0a2320'],
    ]));
    // bronze trim
    ctx.strokeStyle = 'rgba(230,196,124,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-5, sy * 28, 12, 11, 0, sy === -1 ? Math.PI * 1.05 : 0.1, sy === -1 ? Math.PI * 1.95 : Math.PI * 0.95);
    ctx.stroke();
    // horn
    fillPoly(ctx, [-11, sy * 38, -23, sy * 48, -12, sy * 34.6, -4, sy * 39.4], linearGrad(ctx, -23, sy * 48, -4, sy * 34, [
      [0, '#f0e2b8'],
      [0.45, '#b59868'],
      [1, '#594428'],
    ]));
    outline(ctx, [-11, sy * 38, -23, sy * 48, -12, sy * 34.6, -4, sy * 39.4], 'rgba(10,8,6,0.8)', 1.1);
    ellipse(ctx, -9, sy * 25, 4, 2.4, 'rgba(230,246,238,0.35)', sy * 0.4);
    // rune studs
    ellipse(ctx, -3, sy * 31, 1.6, 1.6, '#9ff2cf');
    ellipse(ctx, 2, sy * 33, 1.3, 1.3, '#f4d58c');
  }

  // gauntlets / arms
  for (const sy of [-1, 1]) {
    fillPoly(ctx, [10, sy * 20, 22, sy * 27, 34, sy * 23, 32, sy * 15, 18, sy * 14], linearGrad(ctx, 10, sy * 26, 32, sy * 16, [
      [0, '#98bca9'],
      [0.5, '#3f6f62'],
      [1, '#102c28'],
    ]));
    outline(ctx, [10, sy * 20, 22, sy * 27, 34, sy * 23, 32, sy * 15, 18, sy * 14], 'rgba(4,10,10,0.85)', 1.2);
  }

  // head: cage-helm with verdigris crown
  // crown ring behind
  for (let i = 0; i < 7; i++) {
    const a = -1.6 + i * 0.53;
    const bx = 10 + Math.cos(a) * 8;
    const by = Math.sin(a) * 10;
    const tx = 10 + Math.cos(a) * 22;
    const ty = Math.sin(a) * 24;
    fillPoly(ctx, [bx - 2.6, by - 2, bx + 2.6, by + 2, tx, ty, tx + 2.4, ty + 2.6, bx + 1, by + 3.4], linearGrad(ctx, bx, by, tx, ty, [
      [0, '#f2e3b6'],
      [0.5, '#b28d58'],
      [1, '#4e3b24'],
    ]));
    outline(ctx, [bx - 2.6, by - 2, bx + 2.6, by + 2, tx, ty, tx + 2.4, ty + 2.6, bx + 1, by + 3.4], 'rgba(8,8,6,0.8)', 0.9);
    glow(ctx, tx + 1, ty + 1.4, 7, '#8ff2cf', 0.65);
    ellipse(ctx, tx + 1, ty + 1.4, 2.2, 2.6, '#c8ffe8');
  }
  ellipse(ctx, 16, 0, 10.6, 10, linearGrad(ctx, 7, -10, 24, 10, [
    [0, '#d2e2cf'],
    [0.32, '#6d9484'],
    [0.7, '#2a524a'],
    [1, '#0b2422'],
  ]));
  // cage bars
  ctx.strokeStyle = 'rgba(14,26,24,0.95)';
  ctx.lineWidth = 2.2;
  for (const yy of [-5.4, -1.8, 1.8, 5.4]) {
    ctx.beginPath();
    ctx.moveTo(13, yy);
    ctx.lineTo(25.6, yy * 0.86);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(18, -8.4);
  ctx.lineTo(18, 8.4);
  ctx.stroke();
  // green eyes behind the bars
  glow(ctx, 23, 0, 13, '#8ff2cf', 0.82);
  ellipse(ctx, 23.4, -2.4, 2.1, 1.7, '#c8ffe8');
  ellipse(ctx, 23.4, 2.4, 2.1, 1.7, '#c8ffe8');
  ellipse(ctx, 24.2, -2.4, 0.9, 0.8, '#ffffff');
  ellipse(ctx, 24.2, 2.4, 0.9, 0.8, '#ffffff');
  // bronze brow band
  ctx.strokeStyle = '#e6c47c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8.4, -6.4);
  ctx.quadraticCurveTo(16, -12.4, 24.8, -6.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(8.4, 6.4);
  ctx.quadraticCurveTo(16, 12.4, 24.8, 6.4);
  ctx.stroke();

  // right hand: great flanged mace
  ctx.save();
  ctx.translate(28, 20);
  ctx.rotate(0.24);
  ctx.strokeStyle = '#1d1a16';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -2);
  ctx.lineTo(18, -10);
  ctx.stroke();
  ctx.strokeStyle = '#a88a5c';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-6, -3.2);
  ctx.lineTo(18, -11.2);
  ctx.stroke();
  glow(ctx, 23, -12, 24, '#8ff2cf', 0.55);
  // flanged head
  const mace = [17, -18, 24, -25, 30, -20, 36, -18, 33, -11, 35, -5, 27, -6, 21, -9, 16, -12];
  fillPoly(ctx, mace, linearGrad(ctx, 16, -25, 36, -5, [
    [0, '#d9e8dd'],
    [0.32, '#7d9e91'],
    [0.68, '#35574e'],
    [1, '#122b27'],
  ]));
  outline(ctx, mace, 'rgba(4,8,8,0.85)', 1.2);
  ellipse(ctx, 25.4, -15, 4.4, 4.4, '#183a33');
  ellipse(ctx, 25.4, -15, 2.6, 2.6, '#9ff2cf');
  ellipse(ctx, 24.8, -15.6, 1.2, 1.2, '#ffffff');
  ctx.restore();

  // left hand: swinging chain lantern
  ctx.save();
  ctx.translate(22, -25);
  ctx.strokeStyle = '#b8aa82';
  ctx.lineWidth = 2;
  ctx.setLineDash([3.4, 2.4]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(8, 10, 15, 14);
  ctx.stroke();
  ctx.setLineDash([]);
  glow(ctx, 16, 18, 26, '#6fe8c0', 0.85);
  // cage
  ctx.strokeStyle = '#c8b88c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(16, 16, 8, Math.PI, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(8, 16);
  ctx.lineTo(9.6, 26);
  ctx.lineTo(22.4, 26);
  ctx.lineTo(24, 16);
  ctx.stroke();
  fillEllipse(ctx, 16, 21, 5.4, 6, '#8ff2cf');
  fillEllipse(ctx, 15, 19.6, 2.6, 3, '#f0fff8');
  ellipse(ctx, 11, 25, 2, 1.2, '#c8b88c');
  ellipse(ctx, 21, 25, 2, 1.2, '#c8b88c');
  ctx.restore();

  // snow on shoulders
  soft(ctx, -8, -38, 9, 3.6, ST.snowHi, 0.72);
  soft(ctx, -8, 38, 8, 3.2, ST.snowLight, 0.5);
}

/* ------------------------------------------------------------------ */
/* The Bone Tyrant                                                     */
/* ------------------------------------------------------------------ */

function drawBoneTyrant(ctx: CanvasRenderingContext2D, s: number): void {
  const k = s / 64;
  ctx.scale(k, k);
  glow(ctx, -4, 0, 62, '#ffb15e', 0.24);
  // ragged war-cloak of skin & gold
  fillPoly(ctx, [-24, -14, -42, -30, -38, -16, -54, -14, -44, -4, -58, 8, -44, 10, -50, 26, -36, 20, -32, 34, -20, 16, -8, 10, -8, -10], linearGrad(ctx, -56, 0, -8, 0, [
    [0, '#2a1a12'],
    [0.45, '#5c3a22'],
    [0.82, '#99622e'],
    [1, '#d7a45c'],
  ]));
  outline(ctx, [-24, -14, -42, -30, -38, -16, -54, -14, -44, -4, -58, 8, -44, 10, -50, 26, -36, 20, -32, 34, -20, 16, -8, 10, -8, -10], 'rgba(10,6,4,0.85)', 1.3);

  // massive bone torso
  ellipse(ctx, 0, 0, 28, 26, linearGrad(ctx, -26, -26, 24, 26, [
    [0, '#fff0c8'],
    [0.3, '#e5c78c'],
    [0.64, '#a67c44'],
    [1, '#3e2a16'],
  ]));
  // ribs
  for (let i = 0; i < 4; i++) {
    const bx = -17 + i * 7.4;
    ctx.strokeStyle = i % 2 ? 'rgba(255,244,214,0.8)' : 'rgba(90,60,32,0.7)';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(bx, 0, 17 - i * 1.8, -1.15, 1.15);
    ctx.stroke();
  }
  // spine plates
  for (let i = 0; i < 4; i++) {
    const bx = -22 + i * 5.4;
    fillPoly(ctx, [bx - 3, -4, bx, -10, bx + 3, -4, bx + 2, 4, bx - 2, 4], '#f7ebc6');
    outline(ctx, [bx - 3, -4, bx, -10, bx + 3, -4, bx + 2, 4, bx - 2, 4], 'rgba(40,26,12,0.75)', 0.9);
  }
  // ember heart
  glow(ctx, 7, 0, 24, '#ff9a4a', 0.85);
  ellipse(ctx, 7, 0, 9.4, 9.4, '#2a140c');
  ctx.strokeStyle = '#ffd58a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(7, 0, 7.6, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    ctx.beginPath();
    ctx.moveTo(7 + Math.cos(a) * 2.6, Math.sin(a) * 2.6);
    ctx.lineTo(7 + Math.cos(a) * 6.4, Math.sin(a) * 6.4);
    ctx.stroke();
  }
  ellipse(ctx, 7, 0, 3.4, 3.4, '#ffe2a6');
  ellipse(ctx, 6.4, -0.6, 1.6, 1.6, '#ffffff');
  // glowing cracks
  ctx.strokeStyle = 'rgba(255,176,96,0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(10, -9);
  ctx.lineTo(17, -5);
  ctx.lineTo(15, 2);
  ctx.lineTo(22, 7);
  ctx.moveTo(-10, 10);
  ctx.lineTo(-4, 16);
  ctx.lineTo(-8, 22);
  ctx.stroke();

  // colossal shoulder-skull pauldrons
  for (const sy of [-1, 1]) {
    // skull-like mass
    ellipse(ctx, -6, sy * 28, 15.4, 13.4, linearGrad(ctx, -21, sy * 28 - 13, 10, sy * 28 + 13, [
      [0, '#fff4d4'],
      [0.34, '#e2c48c'],
      [0.7, '#946c3a'],
      [1, '#3a2614'],
    ]));
    // horns on the skull
    fillPoly(ctx, [-16, sy * 36, -27, sy * 46, -14, sy * 33.4, -6, sy * 38], linearGrad(ctx, -27, sy * 46, -6, sy * 34, [
      [0, '#fff3ce'],
      [0.5, '#d5ad70'],
      [1, '#6b4a24'],
    ]));
    outline(ctx, [-16, sy * 36, -27, sy * 46, -14, sy * 33.4, -6, sy * 38], 'rgba(16,10,6,0.82)', 1.1);
    fillPoly(ctx, [2, sy * 37, 10, sy * 48, 4, sy * 32, 10, sy * 29], '#e5c98f');
    outline(ctx, [2, sy * 37, 10, sy * 48, 4, sy * 32, 10, sy * 29], 'rgba(16,10,6,0.82)', 1.1);
    // dark sockets with embers
    ellipse(ctx, 0, sy * 26.6, 4.4, 3.4, '#1a0e08');
    ellipse(ctx, 0.6, sy * 26.4, 2.4, 1.8, '#ffb05e');
    ellipse(ctx, 1.2, sy * 26.2, 1.1, 0.8, '#fff3c8');
    glow(ctx, 0.6, sy * 26.6, 12, '#ff9a4a', 0.65);
    // teeth row
    for (let i = 0; i < 3; i++) {
      fillPoly(ctx, [2 + i * 3, sy * 34 - 1.6, 4.6 + i * 3, sy * 34 + 2, 5.2 + i * 3, sy * 34 - 1.6], '#fff3d6');
    }
    // gold arm ring
    ctx.strokeStyle = '#f6cf7e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(-6, sy * 28, 12.6, 10.6, 0, sy === -1 ? Math.PI * 0.1 : Math.PI * 0.9, sy === -1 ? Math.PI * 0.9 : Math.PI * 1.1);
    ctx.stroke();
    // snow
    soft(ctx, -10, sy * 36, 8, 3.2, ST.snowHi, 0.55);
  }

  // arms & massive bone fists
  for (const sy of [-1, 1]) {
    fillPoly(ctx, [10, sy * 22, 24, sy * 29, 36, sy * 25, 34, sy * 16, 20, sy * 15], linearGrad(ctx, 10, sy * 28, 34, sy * 17, [
      [0, '#f2dfae'],
      [0.42, '#bd945a'],
      [0.78, '#71502c'],
      [1, '#2e1f10'],
    ]));
    outline(ctx, [10, sy * 22, 24, sy * 29, 36, sy * 25, 34, sy * 16, 20, sy * 15], 'rgba(12,8,4,0.84)', 1.2);
    ellipse(ctx, 28, sy * 20, 11.6, 11.2, linearGrad(ctx, 18, sy * 20 - 11, 39, sy * 20 + 11, [
      [0, '#fff2cf'],
      [0.32, '#e4c690'],
      [0.68, '#966e3c'],
      [1, '#3a2715'],
    ]));
    // knuckle bones
    for (let i = 0; i < 3; i++) {
      ellipse(ctx, 35.4, sy * (13.6 + i * 4.6), 4.6, 3.4, '#f8e8be', sy * 0.24);
      outline(ctx, [31.6, sy * (11 + i * 4.6), 38, sy * (11.4 + i * 4.6), 40, sy * (14 + i * 4.6), 36, sy * (16 + i * 4.6), 31.4, sy * (14.8 + i * 4.6)], 'rgba(40,26,12,0.75)', 0.9);
    }
    // claws
    for (let i = 0; i < 3; i++) {
      fillPoly(ctx, [39, sy * (12.6 + i * 4.4), 48, sy * (11 + i * 4.6), 42, sy * (15.6 + i * 4.4)], '#fff2cf');
      outline(ctx, [39, sy * (12.6 + i * 4.4), 48, sy * (11 + i * 4.6), 42, sy * (15.6 + i * 4.4)], 'rgba(40,26,12,0.7)', 0.8);
    }
  }

  // skull head with ember gaze
  ellipse(ctx, 18, 0, 11.4, 10.6, linearGrad(ctx, 8, -10, 30, 10, [
    [0, '#fff6da'],
    [0.38, '#ecd39e'],
    [0.76, '#a67e48'],
    [1, '#3c2914'],
  ]));
  // heavy brow
  fillPoly(ctx, [12, -6.8, 27, -7.4, 30, -3.2, 14, -3.2], '#6e4c28');
  fillPoly(ctx, [12, 6.8, 27, 7.4, 30, 3.2, 14, 3.2], '#6e4c28');
  // eye sockets
  ellipse(ctx, 22, -4.2, 3.6, 2.8, '#160c06', 0.3);
  ellipse(ctx, 22, 4.2, 3.6, 2.8, '#160c06', -0.3);
  ellipse(ctx, 22.6, -4, 2, 1.6, '#ffc070');
  ellipse(ctx, 22.6, 4, 2, 1.6, '#ffc070');
  ellipse(ctx, 23.2, -4, 1, 0.8, '#fffbe8');
  ellipse(ctx, 23.2, 4, 1, 0.8, '#fffbe8');
  glow(ctx, 22.8, 0, 14, '#ff9a4a', 0.85);
  // nasal cavity
  fillPoly(ctx, [27, 0, 24.4, -2.2, 24.4, 2.2], '#1c0f08');
  // jaw & teeth
  fillPoly(ctx, [19, 5.6, 30.4, 3.4, 30.8, 7.2, 25.4, 10.4, 20, 9.4], '#d9b880');
  outline(ctx, [19, 5.6, 30.4, 3.4, 30.8, 7.2, 25.4, 10.4, 20, 9.4], 'rgba(24,14,8,0.82)', 1);
  for (let i = 0; i < 5; i++) {
    fillPoly(ctx, [21 + i * 1.9, 6.2 + i * -0.2, 22.6 + i * 1.9, 6.2 + i * -0.2, 21.8 + i * 1.9, 9.8 - i * 0.3], '#fff7e2');
  }

  // crown of great horns
  const horns: Array<[number, number, number, number, number, number, number, number]> = [
    [-2, -9, -20, -24, -15, -11, -3, -5],
    [2, -10, -12, -34, -4, -24, 2, -8],
    [6, -8, -4, -38, 4, -30, 9, -8],
    [10, -4, 8, -36, 12, -28, 14, -6],
  ];
  for (let i = 0; i < horns.length; i++) {
    const [x0, y0, cx, cy, tipX, tipY, x1, y1] = horns[i];
    fillPoly(ctx, [x0, y0, cx, cy, tipX, tipY, x1, y1], linearGrad(ctx, x0, y0, tipX, tipY, [
      [0, '#fff6da'],
      [0.45, '#e6c78e'],
      [0.8, '#a1773f'],
      [1, '#5a3d1e'],
    ]));
    outline(ctx, [x0, y0, cx, cy, tipX, tipY, x1, y1], 'rgba(16,10,6,0.85)', 1);
    // gold ring near the tip
    ellipse(ctx, tipX + 1, tipY + 3.4, 2, 2, '#f6cf7e');
  }
  // mirrored lower horns (toward +y)
  for (let i = 0; i < horns.length; i++) {
    const [x0, y0, cx, cy, tipX, tipY, x1, y1] = horns[i];
    fillPoly(ctx, [x0, -y0, cx, -cy, tipX, -tipY, x1, -y1], linearGrad(ctx, x0, -y0, tipX, -tipY, [
      [0, '#d8b67e'],
      [0.5, '#a67e48'],
      [1, '#4a3219'],
    ]));
    outline(ctx, [x0, -y0, cx, -cy, tipX, -tipY, x1, -y1], 'rgba(16,10,6,0.85)', 1);
  }

  // colossal cleaver in the right hand
  ctx.save();
  ctx.translate(26, 22);
  ctx.rotate(0.18);
  ctx.strokeStyle = '#1c1410';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -2);
  ctx.lineTo(14, -6);
  ctx.stroke();
  ctx.strokeStyle = '#b58b58';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-6, -3.4);
  ctx.lineTo(14, -7.4);
  ctx.stroke();
  glow(ctx, 24, -10, 26, '#ffb15e', 0.35);
  const cleaver = [10, -12, 22, -24, 36, -26, 46, -20, 52, -8, 44, 4, 32, 8, 20, 2, 12, -3];
  fillPoly(ctx, cleaver, linearGrad(ctx, 12, -26, 48, 6, [
    [0, '#fff4d2'],
    [0.32, '#e3c489'],
    [0.64, '#9a703d'],
    [1, '#3e2a15'],
  ]));
  outline(ctx, cleaver, 'rgba(14,8,4,0.9)', 1.4);
  // blade edge highlight
  ctx.strokeStyle = 'rgba(255,252,236,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(22, -22.6);
  ctx.quadraticCurveTo(40, -26, 50, -8.6);
  ctx.stroke();
  // ember runes
  ctx.strokeStyle = 'rgba(255,150,80,0.9)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(26, -14);
  ctx.lineTo(33, -10);
  ctx.lineTo(29, -3);
  ctx.moveTo(36, -13);
  ctx.lineTo(42, -10);
  ctx.stroke();
  // gold bindings
  for (const [bx, by] of [[15, -7], [42, -3]] as Array<[number, number]>) {
    ellipse(ctx, bx, by, 2.4, 2.4, '#f6cf7e');
    ellipse(ctx, bx - 0.6, by - 0.6, 1, 1, '#fff5d6');
  }
  ctx.restore();
  void mixHex;
}

/* ------------------------------------------------------------------ */
/* The Pale Matriarch                                                  */
/* ------------------------------------------------------------------ */

function drawPaleMatriarch(ctx: CanvasRenderingContext2D, s: number): void {
  const k = s / 66;
  ctx.scale(k, k);
  glow(ctx, -6, 0, 66, '#9fb4ff', 0.4);
  // great veils: layered ribbons spreading like wings
  const veils: Array<{ pts: number[]; a: string; b: string; alpha: number }> = [
    {
      pts: [-10, -12, -28, -34, -52, -40, -44, -28, -58, -24, -44, -18, -54, -8, -36, -8, -24, -4, -8, -2, -8, 2, -24, 4, -36, 8, -54, 8, -44, 18, -58, 24, -44, 28, -52, 40, -28, 34, -10, 12],
      a: '#eef4ff',
      b: '#8ea4e6',
      alpha: 0.9,
    },
    {
      pts: [-6, -8, -22, -24, -42, -28, -34, -18, -46, -14, -34, -9, -40, -2, -24, -3, -8, 0, -7, 0, -8, 3, -24, 3, -40, 2, -34, 9, -46, 14, -34, 18, -42, 28, -22, 24, -6, 8],
      a: '#d5e2ff',
      b: '#5d72bc',
      alpha: 0.88,
    },
  ];
  for (const v of veils) {
    fillPoly(ctx, v.pts, linearGrad(ctx, -58, 0, 0, 0, [
      [0, alpha(v.b, 0.05)],
      [0.4, alpha(v.b, 0.65 * v.alpha)],
      [0.8, alpha(v.a, 0.85 * v.alpha)],
      [1, alpha('#ffffff', 0.9 * v.alpha)],
    ]));
    outline(ctx, v.pts, 'rgba(210,228,255,0.42)', 1);
  }
  // lower veil tails
  for (const sy of [-1, 1]) {
    fillPoly(ctx, [-14, sy * 8, -32, sy * 22, -46, sy * 34, -36, sy * 36, -24, sy * 26, -12, sy * 18], linearGrad(ctx, -46, sy * 34, -12, sy * 10, [
      [0, 'rgba(120,150,220,0)'],
      [0.5, 'rgba(150,180,240,0.5)'],
      [1, 'rgba(230,242,255,0.8)'],
    ]));
    // flowing threads
    ctx.strokeStyle = 'rgba(220,236,255,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-12, sy * 10);
    ctx.bezierCurveTo(-26, sy * 16, -30, sy * 30, -44, sy * 36);
    ctx.stroke();
  }

  // regal torso: layered pale robes
  ellipse(ctx, 0, 0, 17, 16, linearGrad(ctx, -15, -16, 15, 16, [
    [0, '#ffffff'],
    [0.4, '#dbe6ff'],
    [0.76, '#8b9de0'],
    [1, '#33447f'],
  ]));
  // robe folds
  ctx.strokeStyle = 'rgba(70,90,160,0.6)';
  ctx.lineWidth = 1.6;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(-2 + i * 4, -13);
    ctx.quadraticCurveTo(-8 + i * 4, 0, -2 + i * 4, 13);
    ctx.stroke();
  }
  // silver sash & jewel
  ctx.strokeStyle = '#cfe0ff';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-14, -4);
  ctx.quadraticCurveTo(0, 0, 14, -4);
  ctx.stroke();
  ellipse(ctx, 4, -1.4, 3.6, 3.6, '#7fd8ff');
  ellipse(ctx, 3.2, -2.2, 1.6, 1.6, '#ffffff');

  // long sleeves & graceful hands
  for (const sy of [-1, 1]) {
    fillPoly(ctx, [6, sy * 11, 16, sy * 17, 26, sy * 14, 28, sy * 8, 18, sy * 8, 10, sy * 6], linearGrad(ctx, 6, sy * 16, 28, sy * 8, [
      [0, '#eef4ff'],
      [0.55, '#b8c8f4'],
      [1, '#5c70b8'],
    ]));
    outline(ctx, [6, sy * 11, 16, sy * 17, 26, sy * 14, 28, sy * 8, 18, sy * 8, 10, sy * 6], 'rgba(40,54,110,0.6)', 0.9);
    // slender hand
    ellipse(ctx, 29, sy * 10, 3.4, 2.8, '#f2f4ff');
    for (let i = 0; i < 3; i++) {
      fillPoly(ctx, [31, sy * (9.4 + i * 1.5), 38.4 - i * 1.2, sy * (8.2 + i * 2.2), 32, sy * (10.6 + i * 1.5)], '#e9eeff');
    }
  }
  // scepter in the right hand (toward -y)
  ctx.strokeStyle = '#c8d6ff';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(26, -14);
  ctx.lineTo(42, -8);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(26, -15.2);
  ctx.lineTo(42, -9.2);
  ctx.stroke();
  glow(ctx, 43.4, -7.4, 19, '#8fe0ff', 0.9);
  ellipse(ctx, 43.4, -7.4, 6, 6, '#bfefff');
  ellipse(ctx, 42.4, -8.6, 2.6, 2.6, '#ffffff');
  // crescent cradle for the moon orb
  ctx.strokeStyle = '#f4f8ff';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(43.4, -7.4, 8.6, 0.5, Math.PI * 1.5);
  ctx.stroke();

  // high collar / mantle
  for (const sy of [-1, 1]) {
    fillPoly(ctx, [2, sy * 10, -4, sy * 22, 4, sy * 28, 10, sy * 20, 8, sy * 12], linearGrad(ctx, -4, sy * 26, 8, sy * 12, [
      [0, '#f4f8ff'],
      [0.6, '#b2c3f0'],
      [1, '#5c70b8'],
    ]));
    outline(ctx, [2, sy * 10, -4, sy * 22, 4, sy * 28, 10, sy * 20, 8, sy * 12], 'rgba(40,54,110,0.6)', 0.9);
  }

  // halo behind the head
  glow(ctx, 12, 0, 34, '#cfe2ff', 0.6);
  ctx.strokeStyle = 'rgba(236,244,255,0.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(8, 0, 23, 22, 0, Math.PI * 0.62, Math.PI * 1.38);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(180,206,255,0.6)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(8, 0, 27, 26, 0, Math.PI * 0.7, Math.PI * 1.3);
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (0.74 + i * 0.12);
    ellipse(ctx, 8 + Math.cos(a) * 23, Math.sin(a) * 22, 1.8, 1.8, '#e8f4ff');
  }

  // pale mask & serene face
  ellipse(ctx, 18, 0, 8.2, 9.4, linearGrad(ctx, 11, -9, 26, 9, [
    [0, '#ffffff'],
    [0.5, '#e8efff'],
    [1, '#a4b4e8'],
  ]));
  // closed eyes (two crescents)
  ctx.strokeStyle = '#3d4d8f';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(20.4, -3.4, 2.8, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(20.4, 3.4, 2.8, 0.25, Math.PI - 0.25);
  ctx.stroke();
  // third-eye gem
  ellipse(ctx, 21.4, 0, 1.8, 2.4, '#7fd8ff');
  ellipse(ctx, 21, -0.6, 0.8, 1, '#ffffff');
  glow(ctx, 21.4, 0, 8, '#8fe0ff', 0.7);
  // lips
  ctx.strokeStyle = 'rgba(120,130,190,0.75)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(25.4, 2.2);
  ctx.quadraticCurveTo(26.6, 2.8, 25.4, 3.4);
  ctx.stroke();

  // tall ice tiara
  const shards: Array<[number, number, number, number, number, number, number, number]> = [
    [10, -6, 0, -19, 9, -8, 6, -5],
    [12, -8, 5, -27, 14, -8, 12, -4],
    [16, -9, 14, -31, 22, -9, 19, -5],
    [20, -7, 25, -26, 28, -8, 25, -5],
    [23, -5, 34, -19, 30, -6, 28, -4],
  ];
  for (const [x0, y0, tx, ty, x1, y1, bx, by] of shards) {
    fillPoly(ctx, [x0, y0, tx, ty, x1, y1, bx, by], linearGrad(ctx, tx, ty, bx, by, [
      [0, '#ffffff'],
      [0.45, '#cfeeff'],
      [0.8, '#7fb4ee'],
      [1, '#3e5fa8'],
    ]));
    outline(ctx, [x0, y0, tx, ty, x1, y1, bx, by], 'rgba(70,100,180,0.7)', 0.9);
    glow(ctx, tx, ty + 2, 7, '#bfe8ff', 0.7);
    ellipse(ctx, tx, ty + 2, 1.8, 2, '#ffffff');
  }
  // mirrored tiara shards toward +y
  for (const [x0, y0, tx, ty, x1, y1, bx, by] of shards) {
    fillPoly(ctx, [x0, -y0, tx, -ty, x1, -y1, bx, -by], linearGrad(ctx, tx, -ty, bx, -by, [
      [0, '#e8f8ff'],
      [0.5, '#a8c6f6'],
      [1, '#3e5fa8'],
    ]));
    outline(ctx, [x0, -y0, tx, -ty, x1, -y1, bx, -by], 'rgba(70,100,180,0.7)', 0.9);
  }
  ellipse(ctx, 16, 0, 3, 3, '#cfeaff');
  ellipse(ctx, 15.4, -0.6, 1.4, 1.4, '#ffffff');

  // drifting motes & tiny spectral faces in the veil
  for (const [mx, my, mr] of [[-38, -30, 1.8], [-46, 26, 1.6], [-22, -38, 1.3], [-30, 34, 1.4], [36, -22, 1.5], [32, 26, 1.3], [-48, 0, 1.2], [44, 12, 1.2]] as Array<[number, number, number]>) {
    glow(ctx, mx, my, 9, '#bfe0ff', 0.7);
    ellipse(ctx, mx, my, mr, mr, '#ffffff');
  }
  // small stars woven in the veil
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1 + 0.4;
    sparkle(ctx, -30 + Math.cos(a) * 14, Math.sin(a) * 26, 2.8, a, 0.24);
    ctx.fillStyle = 'rgba(240,248,255,0.85)';
    ctx.fill();
  }
}

/* ------------------------------------------------------------------ */
/* The Hollow King                                                     */
/* ------------------------------------------------------------------ */

function drawHollowKing(ctx: CanvasRenderingContext2D, s: number): void {
  const k = s / 74;
  ctx.scale(k, k);
  glow(ctx, -6, 0, 72, '#9f7cff', 0.42);

  // vast starry void-cloak like folded wings
  fillPoly(
    ctx,
    [-22, -14, -40, -34, -38, -20, -58, -32, -50, -16, -68, -20, -54, -6, -68, 2, -52, 5, -62, 18, -48, 14, -52, 30, -36, 20, -34, 38, -22, 22, -10, 12, -8, -8],
    linearGrad(ctx, -68, -10, -4, 8, [
      [0, '#0b0818'],
      [0.35, '#1c1638'],
      [0.62, '#3a2c6e'],
      [0.85, '#6e50b8'],
      [1, '#b894ff'],
    ]),
  );
  outline(ctx, [-22, -14, -40, -34, -38, -20, -58, -32, -50, -16, -68, -20, -54, -6, -68, 2, -52, 5, -62, 18, -48, 14, -52, 30, -36, 20, -34, 38, -22, 22, -10, 12, -8, -8], 'rgba(190,160,255,0.6)', 1.2);
  // mirrored lower wing
  fillPoly(
    ctx,
    [-22, 14, -40, 34, -38, 20, -58, 32, -50, 16, -68, 20, -54, 6, -68, -2, -52, -5, -62, -18, -48, -14, -52, -30, -36, -20, -34, -38, -22, -22, -10, -12, -8, 8],
    linearGrad(ctx, -68, 10, -4, -8, [
      [0, '#0b0818'],
      [0.35, '#1c1638'],
      [0.62, '#3a2c6e'],
      [0.85, '#6e50b8'],
      [1, '#b894ff'],
    ]),
  );
  outline(ctx, [-22, 14, -40, 34, -38, 20, -58, 32, -50, 16, -68, 20, -54, 6, -68, -2, -52, -5, -62, -18, -48, -14, -52, -30, -36, -20, -34, -38, -22, -22, -10, -12, -8, 8], 'rgba(190,160,255,0.6)', 1.2);
  // starfield within the cloak
  const stars: Array<[number, number, number]> = [[-50, -24, 1.2], [-56, -8, 1.6], [-46, 4, 1.1], [-40, -28, 1.3], [-34, 22, 1.4], [-46, 24, 1], [-32, -32, 1], [-38, 10, 1.2], [-26, 30, 1.1], [-52, 12, 0.9], [-30, -20, 1.1], [-58, 24, 0.9]];
  for (const [sx, sy, sr] of stars) {
    sparkle(ctx, sx, sy, sr * 2.8, 0.3, 0.24);
    ctx.fillStyle = 'rgba(232,220,255,0.9)';
    ctx.fill();
  }
  // violet void wisps at the cloak edges
  for (const sy of [-1, 1]) {
    ctx.strokeStyle = 'rgba(190,150,255,0.5)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-42, sy * 30);
    ctx.bezierCurveTo(-58, sy * 40, -66, sy * 28, -74, sy * 34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,220,255,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // massive armoured torso
  ellipse(ctx, 0, 0, 30, 28, linearGrad(ctx, -26, -28, 24, 28, [
    [0, '#7a6bb0'],
    [0.28, '#41376f'],
    [0.62, '#231c46'],
    [1, '#0a0718'],
  ]));
  // gold-trimmed cuirass plates
  fillPoly(ctx, [-12, -18, 10, -15, 16, -4, 6, 2, -14, -4], linearGrad(ctx, -12, -18, 12, 2, [
    [0, '#8d80c4'],
    [0.45, '#4c417f'],
    [1, '#1d173c'],
  ]));
  outline(ctx, [-12, -18, 10, -15, 16, -4, 6, 2, -14, -4], 'rgba(8,5,18,0.9)', 1.2);
  fillPoly(ctx, [-14, 4, 6, 2, 16, 4, 12, 15, -4, 17, -15, 10], linearGrad(ctx, -12, 4, 12, 16, [
    [0, '#5e5394'],
    [0.5, '#322a5c'],
    [1, '#14102c'],
  ]));
  outline(ctx, [-14, 4, 6, 2, 16, 4, 12, 15, -4, 17, -15, 10], 'rgba(8,5,18,0.9)', 1.2);
  // gold trim arcs
  ctx.strokeStyle = 'rgba(232,192,116,0.92)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-11, -14);
  ctx.quadraticCurveTo(2, -7, 8, 2);
  ctx.moveTo(-12, 8);
  ctx.quadraticCurveTo(0, 15, 12, 10);
  ctx.stroke();
  // chest void-heart
  glow(ctx, 8, 0, 30, '#b88cff', 0.92);
  ellipse(ctx, 8, 0, 10.4, 10.4, '#0b0618');
  ctx.strokeStyle = '#d8b8ff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(8, 0, 8.4, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    ctx.beginPath();
    ctx.moveTo(8 + Math.cos(a) * 3.4, Math.sin(a) * 3.4);
    ctx.lineTo(8 + Math.cos(a) * 8.4, Math.sin(a) * 8.4);
    ctx.stroke();
  }
  // star-shaped core
  sparkle(ctx, 8, 0, 7, 0.2, 0.3);
  ctx.fillStyle = '#f4ecff';
  ctx.fill();
  ellipse(ctx, 8, 0, 2.8, 2.8, '#ffffff');
  // violet cracks
  ctx.strokeStyle = 'rgba(200,160,255,0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(14, -10);
  ctx.lineTo(20, -4);
  ctx.lineTo(16, 4);
  ctx.lineTo(24, 10);
  ctx.moveTo(-6, 12);
  ctx.lineTo(0, 20);
  ctx.lineTo(-6, 26);
  ctx.stroke();

  // colossal spiked pauldrons
  for (const sy of [-1, 1]) {
    ellipse(ctx, -6, sy * 30, 16.4, 14.4, linearGrad(ctx, -22, sy * 30 - 14, 10, sy * 30 + 14, [
      [0, '#8e82c2'],
      [0.3, '#4a3f7c'],
      [0.66, '#221b46'],
      [1, '#080614'],
    ]));
    ctx.strokeStyle = 'rgba(240,200,122,0.95)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-6, sy * 30, 13.4, 11.4, 0, sy === -1 ? Math.PI * 1.02 : 0.12, sy === -1 ? Math.PI * 1.98 : Math.PI * 0.98);
    ctx.stroke();
    // three tall spikes
    for (let i = 0; i < 3; i++) {
      const a = -0.6 + i * 0.6;
      const bx = -8 + Math.cos(a) * 11;
      const by = sy * 30 + Math.sin(a) * 10;
      const tx = bx + Math.cos(a) * 3 - 4;
      const ty = by + sy * (16 - i * 2);
      fillPoly(ctx, [bx - 3.4, by, tx, ty, bx + 3.4, by], linearGrad(ctx, bx, by, tx, ty, [
        [0, '#baa8f0'],
        [0.45, '#5c4b9a'],
        [1, '#1a1238'],
      ]));
      outline(ctx, [bx - 3.4, by, tx, ty, bx + 3.4, by], 'rgba(6,4,14,0.9)', 1);
      glow(ctx, tx, ty, 8, '#c09cff', 0.75);
      ellipse(ctx, tx, ty + 1.4, 2.2, 2.2, '#f0e4ff');
    }
    ellipse(ctx, -10, sy * 27, 4.4, 2.6, 'rgba(230,220,255,0.3)', sy * 0.4);
  }

  // arms & clawed gauntlets
  for (const sy of [-1, 1]) {
    fillPoly(ctx, [12, sy * 22, 26, sy * 30, 40, sy * 25, 38, sy * 16, 22, sy * 15], linearGrad(ctx, 12, sy * 28, 38, sy * 17, [
      [0, '#7e70b8'],
      [0.4, '#3e346d'],
      [1, '#100c26'],
    ]));
    outline(ctx, [12, sy * 22, 26, sy * 30, 40, sy * 25, 38, sy * 16, 22, sy * 15], 'rgba(6,4,14,0.92)', 1.3);
    // claw tips
    for (let i = 0; i < 3; i++) {
      fillPoly(ctx, [40, sy * (17 + i * 2.4), 49 - i, sy * (13 + i * 3.8), 43, sy * (20 + i * 2.2)], linearGrad(ctx, 40, sy * 20, 49, sy * 14, [
        [0, '#f2e6ff'],
        [0.5, '#a58ae0'],
        [1, '#3f2f78'],
      ]));
      outline(ctx, [40, sy * (17 + i * 2.4), 49 - i, sy * (13 + i * 3.8), 43, sy * (20 + i * 2.2)], 'rgba(6,4,14,0.85)', 0.9);
    }
  }

  // the great crown: jagged black-iron spikes with gold rims and violet gems
  const crown: Array<[number, number, number, number, number, number, number, number, number, number]> = [
    [4, -9, -12, -24, -26, -34, -18, -16, -6, -7],
    [6, -10, -8, -32, -18, -48, -6, -34, 0, -10],
    [10, -11, 0, -38, -2, -58, 8, -40, 10, -12],
    [14, -10, 12, -38, 18, -56, 22, -36, 19, -11],
    [17, -8, 24, -30, 36, -42, 32, -24, 23, -8],
    [19, -5, 32, -18, 44, -24, 38, -12, 27, -4],
  ];
  for (const [x0, y0, cx, cy, tx, ty, x1, y1, bx, by] of crown) {
    fillPoly(ctx, [x0, y0, cx, cy, tx, ty, x1, y1, bx, by], linearGrad(ctx, bx, by, tx, ty, [
      [0, '#6d60a4'],
      [0.35, '#342b5e'],
      [0.72, '#17122e'],
      [1, '#070512'],
    ]));
    outline(ctx, [x0, y0, cx, cy, tx, ty, x1, y1, bx, by], 'rgba(236,198,120,0.85)', 1.2);
    // gold ridge
    ctx.strokeStyle = 'rgba(244,206,128,0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(cx, cy, tx, ty);
    ctx.stroke();
    // gem at tip
    glow(ctx, tx, ty + 2, 10, '#c79cff', 0.9);
    sparkle(ctx, tx, ty + 2, 4, 0.2, 0.24);
    ctx.fillStyle = '#f6ecff';
    ctx.fill();
    ellipse(ctx, tx, ty + 2, 1.6, 1.6, '#ffffff');
  }
  // mirrored crown spikes toward +y
  for (const [x0, y0, cx, cy, tx, ty, x1, y1, bx, by] of crown) {
    fillPoly(ctx, [x0, -y0, cx, -cy, tx, -ty, x1, -y1, bx, -by], linearGrad(ctx, bx, -by, tx, -ty, [
      [0, '#5e5292'],
      [0.4, '#2e2652'],
      [1, '#070512'],
    ]));
    outline(ctx, [x0, -y0, cx, -cy, tx, -ty, x1, -y1, bx, -by], 'rgba(236,198,120,0.8)', 1.1);
    glow(ctx, tx, -ty - 2, 9, '#c79cff', 0.85);
    sparkle(ctx, tx, -ty - 2, 3.6, 0.2, 0.24);
    ctx.fillStyle = '#f6ecff';
    ctx.fill();
  }

  // hollow face: void inside a black-iron helm
  ellipse(ctx, 21, 0, 9.6, 9.4, linearGrad(ctx, 12, -9, 30, 9, [
    [0, '#7a6cb0'],
    [0.4, '#3a3067'],
    [1, '#0c0920'],
  ]));
  ellipse(ctx, 25, 0, 6.2, 6.8, '#04030b');
  // blazing eyes
  glow(ctx, 28, 0, 16, '#c79cff', 0.9);
  ellipse(ctx, 28, -2.8, 2.4, 1.8, '#ecd4ff');
  ellipse(ctx, 28, 2.8, 2.4, 1.8, '#ecd4ff');
  ellipse(ctx, 28.8, -2.8, 1.1, 0.8, '#ffffff');
  ellipse(ctx, 28.8, 2.8, 1.1, 0.8, '#ffffff');
  // crown band across brow
  ctx.strokeStyle = '#f0c878';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(15, -6);
  ctx.quadraticCurveTo(20, -10, 25, -8);
  ctx.stroke();

  // the greatsword — Night's Edge — forward on the right
  ctx.save();
  ctx.translate(22, 26);
  ctx.rotate(0.14);
  // grip & guard
  ctx.strokeStyle = '#141022';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8, -4);
  ctx.lineTo(8, -2);
  ctx.stroke();
  ellipse(ctx, 9, -2, 5, 5.4, '#f0c878');
  ellipse(ctx, 8.4, -2.6, 2.4, 2.6, '#fff2cc');
  // blade
  const blade = [11, -9, 30, -11, 44, -10, 62, -3, 66, 0, 62, 3, 44, 10, 30, 11, 11, 9, 7, 0];
  glow(ctx, 36, 0, 34, '#b98cff', 0.4);
  fillPoly(ctx, blade, linearGrad(ctx, 10, -11, 58, 9, [
    [0, '#e6dcff'],
    [0.22, '#9c8adc'],
    [0.5, '#4f4090'],
    [0.8, '#241c50'],
    [1, '#0c0922'],
  ]));
  outline(ctx, blade, 'rgba(240,214,160,0.9)', 1.4);
  // fuller
  ctx.strokeStyle = 'rgba(196,156,255,0.95)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(56, 0);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(16, -1);
  ctx.lineTo(52, -1);
  ctx.stroke();
  // runes
  ctx.strokeStyle = 'rgba(244,220,170,0.95)';
  ctx.lineWidth = 1.6;
  for (const [rx, ry] of [[24, 0], [34, 0], [44, 0]] as Array<[number, number]>) {
    ctx.beginPath();
    ctx.moveTo(rx - 2.6, ry - 3);
    ctx.lineTo(rx + 2.6, ry);
    ctx.lineTo(rx - 2.6, ry + 3);
    ctx.stroke();
    ellipse(ctx, rx - 2.2, ry, 1.2, 1.2, '#fff0c8');
  }
  // edge glow
  ctx.strokeStyle = 'rgba(220,190,255,0.85)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(30, -10.4);
  ctx.lineTo(44, -9.6);
  ctx.lineTo(61, -3.2);
  ctx.stroke();
  ctx.restore();

  // ground void motes
  for (const [mx, my, mr] of [[-30, -40, 1.8], [-40, 38, 1.5], [46, -30, 1.6], [40, 30, 1.2], [-62, 10, 1.2], [8, -44, 1.4], [-20, 42, 1.3]] as Array<[number, number, number]>) {
    glow(ctx, mx, my, 10, '#b48cff', 0.72);
    ellipse(ctx, mx, my, mr, mr, '#f0e4ff');
  }
}

/* ------------------------------------------------------------------ */
/* Registry                                                            */
/* ------------------------------------------------------------------ */

const DRAWERS: Record<EnemyType, (ctx: CanvasRenderingContext2D, size: number) => void> = {
  thrall: drawThrall,
  ghoul: drawGhoul,
  acolyte: drawAcolyte,
  golem: drawGolem,
  wraith: drawWraith,
  dreadknight: drawDreadknight,
  gravewarden: drawGravewarden,
  boneTyrant: drawBoneTyrant,
  paleMatriarch: drawPaleMatriarch,
  hollowKing: drawHollowKing,
};

export function getEnemySprite(type: EnemyType): EnemySprite {
  const hit = cache.get(type);
  if (hit) return hit;
  const extent = spriteExtent(type);
  const { canvas, ctx } = makeCanvas(extent * SPRITE_SCALE, extent * SPRITE_SCALE);
  ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  ctx.translate(extent / 2, extent / 2);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  DRAWERS[type](ctx, ENEMIES[type].size);
  const sprite: EnemySprite = { type, canvas, extent, radius: ENEMIES[type].size * 0.5 };
  cache.set(type, sprite);
  return sprite;
}

/** Lazily cached flat-tinted copy of an enemy sprite for status overlays. */
export function getEnemyTint(type: EnemyType, tint: EnemyStatusTint): HTMLCanvasElement {
  const key = `${type}:${tint}`;
  const hit = tintCache.get(key);
  if (hit) return hit;
  const base = getEnemySprite(type);
  const { canvas, ctx } = makeCanvas(base.canvas.width, base.canvas.height);
  ctx.drawImage(base.canvas, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = alpha(TINT[tint], 0.62);
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // brighten edges a touch so the tint reads on dark silhouettes
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = alpha(TINT[tint], 0.25);
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  tintCache.set(key, canvas);
  return canvas;
}

export const TINT_COLORS = TINT;
export const ENEMY_SPRITE_SCALE = SPRITE_SCALE;

/** No-op wrapper documenting the mixHex import for future palettes. */
export { mixHex };

/* White-hot hit-flash copy, cached per enemy type. */
const flashCache = new Map<EnemyType, HTMLCanvasElement>();

export function getEnemyFlash(type: EnemyType): HTMLCanvasElement {
  const hit = flashCache.get(type);
  if (hit) return hit;
  const base = getEnemySprite(type);
  const { canvas, ctx } = makeCanvas(base.canvas.width, base.canvas.height);
  ctx.drawImage(base.canvas, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(255,250,236,0.92)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  flashCache.set(type, canvas);
  return canvas;
}
