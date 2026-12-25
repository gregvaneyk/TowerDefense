/**
 * Rimecaller — ice-crystal spires tended by hooded frost mages.
 * Mastery A (Glacier Spire): smooth blue-white glacier pillar inside a snowflake halo.
 * Mastery B (Shatter Spire): a fan of jagged indigo shards with violet-white fractures.
 */
import type { FamilyArt } from './types';
import {
  ST,
  softBlob,
  plinth,
  cloth,
  iceCrystal,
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

interface IcePal {
  hi: string;
  mid: string;
  deep: string;
  core: string;
  dais: [string, string, string];
  inlay: string;
  mage: [string, string, string];
  trim: string;
}

function icePal(tier: TierKey): IcePal {
  if (tier === '4a') {
    return {
      hi: '#f8feff',
      mid: '#a6ecff',
      deep: '#2b8ec6',
      core: '#d8faff',
      dais: ['#d5e7f3', '#7fa2bb', '#324f68'],
      inlay: '#c4f4ff',
      mage: ['#d9f2ff', '#6ba6c9', '#1f5276'],
      trim: '#f2fdff',
    };
  }
  if (tier === '4b') {
    return {
      hi: '#f4ecff',
      mid: '#96a4ff',
      deep: '#383a9e',
      core: '#ffd4ff',
      dais: ['#c0c4e8', '#666eab', '#272b5e'],
      inlay: '#e9b6ff',
      mage: ['#8b8ee0', '#3d3d92', '#161844'],
      trim: '#ffd6fb',
    };
  }
  const lvl = levelOf(tier);
  return {
    hi: '#ecfbff',
    mid: lvl >= 3 ? '#88e0ff' : '#7fd8ff',
    deep: '#1e76a8',
    core: '#c4f6ff',
    dais: ['#c3dcea', '#6d90aa', '#2a465e'],
    inlay: '#8fe8ff',
    mage: lvl >= 2 ? ['#64b6de', '#2b6f9b', '#0f3556'] : ['#5aa9d2', '#28668f', '#0e304e'],
    trim: '#e6fbff',
  };
}

/* ------------------------------------------------------------------ */
/* Small parts                                                         */
/* ------------------------------------------------------------------ */

function snowflake(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, rot = 0, lw = 1.3): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(c * r, s * r);
    ctx.moveTo(c * r * 0.62, s * r * 0.62);
    ctx.lineTo(c * r * 0.62 + Math.cos(a + 0.9) * r * 0.28, s * r * 0.62 + Math.sin(a + 0.9) * r * 0.28);
    ctx.moveTo(c * r * 0.62, s * r * 0.62);
    ctx.lineTo(c * r * 0.62 + Math.cos(a - 0.9) * r * 0.28, s * r * 0.62 + Math.sin(a - 0.9) * r * 0.28);
    ctx.stroke();
  }
  ctx.restore();
}

function haloRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string, strength = 1): void {
  softBlob(ctx, cx, cy, rx * 1.35, ry * 1.35, color, 0.2 * strength);
  ctx.save();
  ctx.strokeStyle = alpha(color, 0.82);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.94, Math.PI * 1.72);
  ctx.stroke();
  ctx.strokeStyle = alpha(color, 0.42);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.86, ry * 0.86, 0, Math.PI * 1.06, Math.PI * 1.62);
  ctx.stroke();
  // tiny rune ticks on the ring
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (1.02 + i * 0.15);
    const px = cx + Math.cos(a) * rx * 0.93;
    const py = cy + Math.sin(a) * ry * 0.93;
    sparkle(ctx, px, py, 2.4, a, 0.25);
    ctx.fillStyle = alpha(color, 0.9);
    ctx.fill();
  }
  ctx.restore();
}

function frostMage(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  p: IcePal,
  tier: TierKey,
): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // ground shadow
  fillEllipse(ctx, 1.5, 2.5, 11, 5.4, 'rgba(2,5,10,0.62)');
  // long robe
  fillPoly(
    ctx,
    [-5.4, -20, 4.6, -21, 8.4, -10, 11, 2.6, -10.6, 3, -8.2, -8, -7.4, -15],
    linearGrad(ctx, -10, -21, 9, 4, [
      [0, p.mage[0]],
      [0.45, p.mage[1]],
      [1, p.mage[2]],
    ]),
  );
  ctx.strokeStyle = alpha(p.mage[2], 0.85);
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // hem trim
  ctx.strokeStyle = alpha(p.trim, 0.85);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-10.4, 1.6);
  ctx.quadraticCurveTo(0, 4.2, 10.6, 2.2);
  ctx.stroke();
  // robe fold
  ctx.strokeStyle = alpha(p.mage[2], 0.7);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-1, -9);
  ctx.quadraticCurveTo(-2, -2, -3.4, 2.6);
  ctx.moveTo(3, -8);
  ctx.quadraticCurveTo(4.6, -2, 5.6, 2.8);
  ctx.stroke();
  // sash
  ctx.strokeStyle = alpha(p.inlay, 0.8);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-6.8, -7);
  ctx.quadraticCurveTo(0, -5, 6.8, -7.4);
  ctx.stroke();
  // sleeves / arms (right arm reaching to the staff)
  ctx.strokeStyle = p.mage[1];
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, -15);
  ctx.quadraticCurveTo(9, -13, 11.6, -18);
  ctx.stroke();
  ctx.strokeStyle = p.mage[0];
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(5, -16.4);
  ctx.quadraticCurveTo(9, -14.8, 11.2, -18.6);
  ctx.stroke();
  // staff
  ctx.strokeStyle = '#20374d';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(10.6, 2.4);
  ctx.lineTo(12.6, -34);
  ctx.stroke();
  ctx.strokeStyle = A ? '#e6fbff' : '#6fa8c8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(10.2, 2);
  ctx.lineTo(12.2, -33.4);
  ctx.stroke();
  // staff crystal
  bakedGlow(ctx, 12.8, -36.6, 17, A ? '#d8faff' : B ? '#d9b6ff' : '#8fe8ff', 0.7);
  fillPoly(ctx, [12.8, -44, 16.8, -37.6, 13.4, -32.4, 9.6, -37.6], linearGrad(ctx, 9, -44, 17, -32, [
    [0, p.hi],
    [0.5, p.mid],
    [1, p.deep],
  ]));
  ctx.strokeStyle = alpha('#ffffff', 0.7);
  ctx.lineWidth = 0.8;
  ctx.stroke();
  // hand on staff
  fillEllipse(ctx, 11.6, -18.6, 2.2, 2.2, '#d9c9b2');
  // hood / head
  fillPoly(ctx, [-7, -22, -6, -29.6, -2.4, -34.6, 0.4, -36, 4.4, -34, 6.2, -28.6, 4, -22.6, 0, -21], linearGrad(ctx, -7, -36, 5, -22, [
    [0, p.mage[0]],
    [0.55, p.mage[1]],
    [1, p.mage[2]],
  ]));
  ctx.strokeStyle = alpha(p.mage[2], 0.85);
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // face darkness & glowing eyes
  fillEllipse(ctx, 0.4, -27, 4, 4.6, 'rgba(8,14,22,0.94)');
  fillEllipse(ctx, -0.8, -27.4, 1.1, 0.85, '#c9f8ff');
  fillEllipse(ctx, 2, -27.4, 1.1, 0.85, '#c9f8ff');
  softBlob(ctx, 0.6, -27.4, 6.6, 3.6, '#8fe8ff', 0.4);
  // hood rim
  ctx.strokeStyle = alpha(p.trim, 0.9);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-6.2, -24.6);
  ctx.quadraticCurveTo(-6.4, -32.4, -0.4, -35.2);
  ctx.stroke();
  if (lvl >= 3) {
    // crown of ice spikes
    for (let i = 0; i < 3; i++) {
      const a = -1.9 + i * 0.5;
      fillPoly(ctx, [Math.cos(a) * 5.4 - 0.6, -33 + Math.sin(a) * 1.6, Math.cos(a) * 9.4, -36.8 + Math.sin(a) * 2.2, Math.cos(a) * 5.4 + 1.6, -32 + Math.sin(a) * 1.6], alpha(p.hi, 0.95));
    }
    fillEllipse(ctx, 0, -34.8, 1.5, 1.5, p.inlay);
  }
  if (A) {
    // silver-white mantle
    fillPoly(ctx, [-8.4, -21, -2, -24.4, 5, -22.6, 7.6, -19.4, 2, -18, -3, -19.4, -8, -17.6], alpha('#f4fdff', 0.92));
  }
  if (B) {
    // violet arcane sigil orbiting the shoulders
    ctx.strokeStyle = alpha('#ffd4ff', 0.8);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, -18, 12, 4, -0.2, 0.2, Math.PI * 1.5);
    ctx.stroke();
  }
  ctx.restore();
}

function frozenBanner(ctx: CanvasRenderingContext2D, x: number, y: number, p: IcePal, tier: TierKey): void {
  const A = tier === '4a';
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#263a4d';
  ctx.beginPath();
  rr(ctx, -1.6, -42, 3.2, 46, 1.4);
  ctx.fill();
  ctx.fillStyle = '#7ea6c0';
  ctx.beginPath();
  rr(ctx, -1.6, -42, 1.2, 46, 0.6);
  ctx.fill();
  fillEllipse(ctx, 0, -43.6, 3, 3.2, p.inlay);
  fillEllipse(ctx, -0.5, -44.2, 1.4, 1.5, '#ffffff');
  fillPoly(
    ctx,
    [1.4, -38, 20.6, -36.4, 18.6, -29.4, 22, -24.4, 17.6, -20, 19.4, -13.4, 1.4, -16.6],
    linearGrad(ctx, 1, -38, 20, -14, [
      [0, A ? '#6fb4de' : '#3f7fb0'],
      [0.55, A ? '#2a6c9c' : '#245a88'],
      [1, '#0d2a44'],
    ]),
  );
  ctx.strokeStyle = alpha(p.trim, 0.8);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(3, -35);
  ctx.lineTo(19, -33.6);
  ctx.stroke();
  snowflake(ctx, 10, -26, 5, alpha(p.hi, 0.92), 0.3, 1.1);
  ctx.restore();
}

function crystalCluster(ctx: CanvasRenderingContext2D, tier: TierKey, p: IcePal): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  if (A) {
    // Glacier Spire: massive smooth central pillar, flanked by stepped crystals
    haloRing(ctx, 1, -50, 29, 25, p.inlay, 1);
    snowflake(ctx, 1, -50, 20, alpha(p.hi, 0.42), 0.2, 1.2);
    iceCrystal(ctx, -14, 4, 46, 15, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, -5);
    iceCrystal(ctx, 16, 5, 42, 14, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 5);
    iceCrystal(ctx, 1.4, 7, 86, 29, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 0);
    iceCrystal(ctx, -22, 7, 30, 10, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, -8);
    iceCrystal(ctx, 24, 8, 26, 9, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 9);
    // bright heart in the glacier
    bakedGlow(ctx, 1, -32, 28, p.core, 0.62);
    sparkle(ctx, 1, -48, 7, 0.2, 0.2);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
    return;
  }
  if (B) {
    // Shatter Spire: a fan of jagged blades
    iceCrystal(ctx, -23, 9, 30, 10, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, -13);
    iceCrystal(ctx, 23, 9, 32, 10, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 14);
    iceCrystal(ctx, -14, 6, 52, 14, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, -10);
    iceCrystal(ctx, 14, 6, 56, 14, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 9);
    iceCrystal(ctx, -7, 4, 40, 12, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, -4);
    iceCrystal(ctx, 8, 4, 42, 12, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 5);
    iceCrystal(ctx, 1, 7, 72, 20, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 0);
    // violet fracture lines across the central blade
    ctx.strokeStyle = alpha('#ffd6ff', 0.9);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(1, -60);
    ctx.lineTo(-3, -46);
    ctx.lineTo(3, -38);
    ctx.lineTo(-1, -24);
    ctx.moveTo(2, -46);
    ctx.lineTo(8, -40);
    ctx.stroke();
    bakedGlow(ctx, 1, -36, 24, '#ffd4ff', 0.34);
    sparkle(ctx, 1, -66, 5, 0.4, 0.2);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fill();
    return;
  }
  if (lvl >= 3) {
    haloRing(ctx, 1, -55, 26, 22, p.inlay, 0.9);
    snowflake(ctx, 1, -55, 17, alpha(p.hi, 0.34), 0.25, 1.2);
    iceCrystal(ctx, -12, 4, 48, 14, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, -5);
    iceCrystal(ctx, 14, 5, 43, 13, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 5);
    iceCrystal(ctx, 2, 7, 74, 23, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 0);
    iceCrystal(ctx, -22, 8, 30, 10, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, -8);
    iceCrystal(ctx, 24, 8, 28, 9, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 9);
    return;
  }
  if (lvl === 2) {
    iceCrystal(ctx, -9, 4, 40, 12, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, -5);
    iceCrystal(ctx, 11, 5, 36, 11, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 5);
    iceCrystal(ctx, 2, 7, 60, 18, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 0);
    iceCrystal(ctx, 16, 8, 20, 8, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 6);
    return;
  }
  iceCrystal(ctx, -7, 4, 32, 10, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, -5);
  iceCrystal(ctx, 10, 5, 27, 9, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 5);
  iceCrystal(ctx, 2, 7, 46, 15, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 0);
  iceCrystal(ctx, 13, 8, 16, 7, { hi: p.hi, mid: p.mid, deep: p.deep, core: p.core }, 5);
}

function drawBase(ctx: CanvasRenderingContext2D, tier: TierKey): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  const p = icePal(tier);

  softBlob(ctx, 4, 13, 52, 27, '#02050c', 0.7);
  plinth(ctx, lvl >= 3 ? 34 : 31, lvl >= 3 ? 17 : 16, 8, {
    inlay: p.inlay,
    snow: 1,
    tint: p.dais,
    rim: alpha(p.inlay, 0.6),
  });
  // frost creeping over the dais
  for (let i = 0; i < 6; i++) {
    const a = -0.5 + i * 0.55;
    softBlob(ctx, Math.cos(a) * 26, 11 + Math.sin(a) * 12, 8, 3.2, p.hi, 0.4, a);
  }
  // small ice shards around the rim
  const rimShards: Array<[number, number, number, number]> = [
    [-29, 12, 16, 6],
    [28, 13, 14, 6],
    [19, 20, 12, 5],
    [-18, 20, 10, 5],
    [31, 5, 12, 5],
  ];
  for (const [sx, sy, sh, sw] of rimShards) {
    iceCrystal(ctx, sx, sy, sh, sw, { hi: p.hi, mid: p.mid, deep: p.deep }, (sx / 30) * 3);
  }
  // mage(s)
  if (lvl >= 3 || A || B) {
    frostMage(ctx, -21, 7, A ? 1.16 : B ? 1.1 : 1.08, p, tier);
    if (A) frostMage(ctx, 26, 8, 0.86, { ...p, mage: ['#b9e4f8', '#5790b3', '#194463'] }, tier);
  } else {
    frostMage(ctx, lvl === 2 ? -18 : -15, 7, lvl === 2 ? 1.02 : 0.92, p, tier);
  }
  // the crystal spire
  crystalCluster(ctx, tier, p);
  // banner for higher tiers
  if (lvl >= 3 || A) frozenBanner(ctx, 29, 4, p, tier);
  // snow drifts around the foot
  softBlob(ctx, 4, 21, 30, 7, ST.snowHi, 0.62);
  softBlob(ctx, -27, 16, 12, 5, ST.snowHi, 0.8);
  softBlob(ctx, 26, 18, 10, 4.4, ST.snowLight, 0.8);
  // cold breathing glow at the base
  bakedGlow(ctx, 2, -18, 44, p.inlay, 0.2);
  void B;
}

/* ------------------------------------------------------------------ */
/* Head — the floating aiming shard                                    */
/* ------------------------------------------------------------------ */

function drawHead(ctx: CanvasRenderingContext2D, tier: TierKey): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  const p = icePal(tier);
  const s = lvl === 1 ? 0.86 : lvl === 2 ? 0.94 : 1.02;

  ctx.save();
  ctx.scale(s, s);

  // frosty comet trail
  fillPoly(
    ctx,
    [-28, -1, -18, -5.6, -7, -6.4, 0, -3.4, 0, 3.4, -7, 6.2, -19, 5.2, -28, 1.4, -21, 0],
    linearGrad(ctx, -28, 0, 2, 0, [
      [0, alpha(p.mid, 0)],
      [0.4, alpha(p.mid, 0.4)],
      [1, alpha(p.core, 0.75)],
    ]),
  );
  bakedGlow(ctx, 6, 0, 26, p.mid, 0.55);
  // orbit ring
  ctx.strokeStyle = alpha(p.hi, 0.65);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(4, 0, 16, 9, 0, 0.3, Math.PI * 1.6);
  ctx.stroke();

  // main ice shard pointing along +x
  const len = A ? 25 : B ? 29 : 22;
  fillPoly(
    ctx,
    [-8, -4.2, 4, -6.8, len, 0, 4, 6.8, -8, 4.2, -12, 0],
    linearGrad(ctx, -10, -7, len, 6, [
      [0, p.hi],
      [0.45, p.mid],
      [1, p.deep],
    ]),
  );
  ctx.strokeStyle = alpha('#ffffff', 0.72);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-8, -4.2);
  ctx.lineTo(4, -6.8);
  ctx.lineTo(len, 0);
  ctx.stroke();
  ctx.strokeStyle = alpha('#ffffff', 0.9);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(len - 1, 0);
  ctx.lineTo(-9, 0);
  ctx.stroke();
  // facet seam
  ctx.strokeStyle = alpha(p.deep, 0.6);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(1, 0.4);
  ctx.lineTo(len - 6, 3.4);
  ctx.stroke();

  if (A) {
    // snowflake arms: two shards angled off the main one
    for (const a of [-0.62, 0.62]) {
      ctx.save();
      ctx.rotate(a);
      fillPoly(ctx, [-2, -3, 15, -4.6, 22, 0, 15, 4.6, -2, 3], linearGrad(ctx, 0, -5, 22, 5, [
        [0, p.hi],
        [0.5, p.mid],
        [1, p.deep],
      ]));
      ctx.restore();
    }
    bakedGlow(ctx, 0, 0, 24, p.core, 0.72);
    snowflake(ctx, -2, 0, 7, alpha('#ffffff', 0.85), 0.3, 1.2);
  } else if (B) {
    // jagged back blades + violet fracture
    for (const a of [-0.7, 0.7]) {
      ctx.save();
      ctx.rotate(a);
      fillPoly(ctx, [-3, -2.8, 13, -4.2, 19, 0, 12, 3.8, -3, 2.6], alpha(p.mid, 0.92));
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(255,214,255,0.9)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(2, -3.4);
    ctx.lineTo(9, -0.6);
    ctx.lineTo(14, 2.2);
    ctx.stroke();
    sparkle(ctx, len - 4, 0, 4, 0.3, 0.2);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
  }

  // glowing heart
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 8.6);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.34, p.core);
  g.addColorStop(0.72, alpha(p.mid, 0.65));
  g.addColorStop(1, alpha(p.mid, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 8.8, 0, TAU);
  ctx.fill();
  sparkle(ctx, 0, 0, 5.4, 0.2, 0.22);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();

  // frost motes
  sparkle(ctx, 22, -11, 2.6, 0.2, 0.24);
  ctx.fillStyle = alpha(p.hi, 0.9);
  ctx.fill();
  sparkle(ctx, 17, 11, 2, 0.5, 0.24);
  ctx.fill();
  fillEllipse(ctx, -18, -8, 1.6, 1.6, alpha(p.hi, 0.7));
  fillEllipse(ctx, -23, 7, 1.2, 1.2, alpha(p.hi, 0.5));

  ctx.restore();
}

export const frostArt: FamilyArt = {
  pivot: {
    1: { x: 2, y: -56 },
    2: { x: 2, y: -68 },
    3: { x: 2, y: -82 },
    '4a': { x: 1, y: -92 },
    '4b': { x: 1, y: -80 },
  },
  headMode: 'aim',
  drawBase,
  drawHead,
};
