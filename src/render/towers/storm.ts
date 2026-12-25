/**
 * Stormspire — rune-carved iron rods bound in copper coils.
 * Mastery A (Tempest Crown): a golden crown of prongs, orbiting charge orbs and a halo ring.
 * Mastery B (Stormbreaker): a towering dark-steel spire wielding a great rune-bladed thunder spear.
 */
import type { FamilyArt } from './types';
import {
  ST,
  softBlob,
  plinth,
  stoneDrum,
  timberPost,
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

interface StormPal {
  steelHi: string;
  steelMid: string;
  steelDark: string;
  steelDeep: string;
  copper: string;
  copperHi: string;
  copperDark: string;
  gold: string;
  goldHi: string;
  goldDark: string;
  elec: string;
  elecHot: string;
  inlay: string;
}

function stormPal(tier: TierKey): StormPal {
  if (tier === '4a') {
    return {
      steelHi: '#d7e4f6',
      steelMid: '#6b7fa3',
      steelDark: '#293b5c',
      steelDeep: '#101a30',
      copper: '#f6b56a',
      copperHi: '#fff0c6',
      copperDark: '#8c531f',
      gold: '#ffe08a',
      goldHi: '#fff8dc',
      goldDark: '#a1702f',
      elec: '#aee8ff',
      elecHot: '#ffffff',
      inlay: '#ffe08a',
    };
  }
  if (tier === '4b') {
    return {
      steelHi: '#cbdff6',
      steelMid: '#55708f',
      steelDark: '#1e304c',
      steelDeep: '#0b1426',
      copper: '#c7d3e3',
      copperHi: '#f2f8ff',
      copperDark: '#465875',
      gold: '#f2c978',
      goldHi: '#fff2cc',
      goldDark: '#8f6427',
      elec: '#cfeaff',
      elecHot: '#ffffff',
      inlay: '#f2c978',
    };
  }
  const lvl = levelOf(tier);
  return {
    steelHi: lvl >= 3 ? '#c5d5ea' : '#b7c6dc',
    steelMid: lvl >= 2 ? '#5c6d8a' : '#566580',
    steelDark: '#233049',
    steelDeep: '#0d1425',
    copper: lvl >= 2 ? '#e59d5c' : '#d28f57',
    copperHi: '#ffd6a2',
    copperDark: '#774523',
    gold: lvl >= 3 ? '#f2c978' : '#caa15e',
    goldHi: '#ffeab7',
    goldDark: '#805b28',
    elec: '#9cc8ff',
    elecHot: '#eff8ff',
    inlay: '#9cc8ff',
  };
}

/* ------------------------------------------------------------------ */
/* Parts                                                               */
/* ------------------------------------------------------------------ */

function coil(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, p: StormPal): void {
  // lower lip / thickness
  fillEllipse(ctx, x, y + ry * 0.6, rx * 1.02, ry * 0.86, alpha('#0a0e16', 0.85));
  fillEllipse(ctx, x, y, rx, ry, linearGrad(ctx, x - rx, y, x + rx, y, [
    [0, p.copperHi],
    [0.3, p.copper],
    [0.72, p.copperDark],
    [1, '#2a1a0e'],
  ]));
  // inner hole
  fillEllipse(ctx, x, y - ry * 0.1, rx * 0.5, ry * 0.46, 'rgba(6,9,15,0.85)');
  // rim highlight
  ctx.strokeStyle = alpha(p.copperHi, 0.85);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.94, ry * 0.9, 0, Math.PI * 1.05, Math.PI * 1.85);
  ctx.stroke();
  // wrap seam
  ctx.strokeStyle = alpha(p.copperDark, 0.8);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + rx * 0.5, y + ry * 0.3);
  ctx.quadraticCurveTo(x + rx * 0.9, y + ry * 0.1, x + rx * 0.92, y - ry * 0.35);
  ctx.stroke();
}

function cable(ctx: CanvasRenderingContext2D, pts: number[], color = '#141a24', hi = '#5a6a84'): void {
  ctx.strokeStyle = 'rgba(2,4,8,0.6)';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = hi;
  ctx.lineWidth = 0.9;
  ctx.stroke();
}

/** Small static arc for decoration (thin, crisp, no blur). */
function arcLine(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, width = 1.4, seed = 1): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  const n = 5;
  const dx = (x1 - x0) / n;
  const dy = (y1 - y0) / n;
  let s = seed * 9301 + 49297;
  const rnd = (): number => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  for (let i = 1; i < n; i++) {
    const off = (i === n - 1 ? 0 : 1) * (rnd() * 2 - 1) * 5;
    ctx.lineTo(x0 + dx * i + (dy / Math.hypot(dx, dy)) * off, y0 + dy * i - (dx / Math.hypot(dx, dy)) * off);
  }
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

function groundingPylon(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, p: StormPal, glow = true): void {
  fillEllipse(ctx, x + 2, y + 3, 10, 5.5, 'rgba(2,5,10,0.62)');
  fillEllipse(ctx, x, y + 1.6, 9, 4.6, ST.snowLight);
  // iron post
  ctx.fillStyle = p.steelDeep;
  ctx.beginPath();
  rr(ctx, x - 3, y - h, 6, h + 3, 2);
  ctx.fill();
  ctx.fillStyle = linearGrad(ctx, x - 3, 0, x + 3, 0, [
    [0, p.steelHi],
    [0.45, p.steelMid],
    [1, p.steelDark],
  ]);
  ctx.beginPath();
  rr(ctx, x - 2.4, y - h + 0.6, 4.8, h + 1.6, 1.8);
  ctx.fill();
  // gold cap + orb
  fillEllipse(ctx, x, y - h, 4.8, 4.2, p.goldDark);
  fillEllipse(ctx, x - 0.5, y - h - 0.6, 3.4, 3, p.gold);
  fillEllipse(ctx, x - 1, y - h - 1.2, 1.5, 1.3, p.goldHi);
  fillEllipse(ctx, x, y - h - 6, 3.2, 3.2, p.elecHot);
  if (glow) {
    bakedGlow(ctx, x, y - h - 6, 14, p.elec, 0.75);
    arcLine(ctx, x, y - h - 7, x + (x < 0 ? -8 : 8), y - h - 16, alpha(p.elec, 0.85), 1.2, x + 3);
  }
  // small insulator rings
  for (let i = 0; i < 2; i++) fillEllipse(ctx, x, y - h * 0.45 - i * 5, 5, 1.8, p.copperDark);
}

function drawBase(ctx: CanvasRenderingContext2D, tier: TierKey): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  const p = stormPal(tier);

  softBlob(ctx, 4, 13, 52, 28, '#02050c', 0.72);
  plinth(ctx, 33, 17, 8, {
    inlay: p.inlay,
    snow: 1,
    tint: [p.steelHi, p.steelMid, p.steelDark],
    rim: alpha(p.elec, 0.55),
  });
  // snowy boulders hugging the base
  fillPoly(ctx, [-34, 14, -39, 5, -31, -1, -24, 6, -25, 14], linearGrad(ctx, -38, -1, -26, 14, [
    [0, '#b7c8da'],
    [0.5, '#61758b'],
    [1, '#223144'],
  ]));
  fillPoly(ctx, [26, 16, 30, 5, 38, 2, 41, 9, 36, 16], linearGrad(ctx, 30, 2, 38, 16, [
    [0, '#b7c8da'],
    [0.5, '#61758b'],
    [1, '#223144'],
  ]));
  softBlob(ctx, -32, 0, 12, 4.4, ST.snowHi, 0.9);
  softBlob(ctx, 35, 2, 10, 4, ST.snowHi, 0.85);

  if (lvl === 1 && !A && !B) {
    // squat rune pedestal + short rod with 3 copper coils
    stoneDrum(ctx, 3, -12, 18, { inlay: p.inlay, courses: 2 });
    cable(ctx, [-12, 6, -20, 2, -24, -6, -20, -16], '#161c26', p.copperDark);
    cable(ctx, [12, 6, 19, 3, 24, -4, 21, -12], '#161c26', p.copperDark);
    // central rod
    fillPoly(ctx, [-3.4, 2, -2.2, -54, 2.2, -54, 3.4, 2], linearGrad(ctx, -3.4, 0, 3.4, 0, [
      [0, p.steelHi],
      [0.42, p.steelMid],
      [1, p.steelDark],
    ]));
    // coils
    coil(ctx, 0, -25, 10.5, 4.2, p);
    coil(ctx, 0, -33, 9.4, 3.8, p);
    coil(ctx, 0, -41, 8, 3.2, p);
    // iron collar + rune
    fillEllipse(ctx, 0, -17, 7, 3.2, p.steelDark);
    fillEllipse(ctx, 0, -17.6, 6, 2.4, p.steelMid);
    runeGlyph(ctx, 0, -7, 4, alpha(p.inlay, 0.9), 'diamond');
    bakedGlow(ctx, 0, -7, 11, p.elec, 0.45);
    // little arcs
    arcLine(ctx, 6, -44, 16, -52, alpha(p.elec, 0.85), 1.3, 2);
    arcLine(ctx, -6, -34, -16, -40, alpha(p.elec, 0.6), 1.1, 5);
    bakedGlow(ctx, 0, -46, 18, p.elec, 0.4);
    softBlob(ctx, -12, 18, 14, 4.4, ST.snowHi, 0.85);
    softBlob(ctx, 15, 19, 12, 4, ST.snowLight, 0.75);
    return;
  }

  if (lvl === 2 && !A && !B) {
    stoneDrum(ctx, 4, -17, 22, { inlay: p.inlay, courses: 3 });
    groundingPylon(ctx, -28, 12, 26, p);
    groundingPylon(ctx, 28, 12, 23, p);
    cable(ctx, [-26, 8, -20, 0, -12, -8, -9, -22], '#151b25', p.copperDark);
    cable(ctx, [26, 8, 21, 0, 12, -8, 9, -22], '#151b25', p.copperDark);
    // iron column
    fillPoly(ctx, [-5.6, -12, -4, -58, 4, -58, 5.6, -12], linearGrad(ctx, -5.6, 0, 5.6, 0, [
      [0, p.steelHi],
      [0.4, p.steelMid],
      [1, p.steelDark],
    ]));
    ctx.strokeStyle = 'rgba(4,7,12,0.8)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // rune band on the column
    runeGlyph(ctx, 0, -47, 3.6, alpha(p.inlay, 0.92), 'star');
    bakedGlow(ctx, 0, -47, 12, p.elec, 0.45);
    // coils stack
    coil(ctx, 0, -22, 13, 4.8, p);
    coil(ctx, 0, -30, 12, 4.4, p);
    coil(ctx, 0, -38, 10.4, 3.8, p);
    // floating iron rings around rod
    for (const [ry, rr2] of [[-44, 19], [-51, 15]] as Array<[number, number]>) {
      ctx.strokeStyle = alpha(p.steelHi, 0.8);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, ry, rr2, rr2 * 0.34, 0, Math.PI * 0.08, Math.PI * 0.92);
      ctx.stroke();
      ctx.strokeStyle = alpha(p.steelDeep, 0.9);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, ry + 1.2, rr2, rr2 * 0.34, 0, Math.PI * 0.08, Math.PI * 0.92);
      ctx.stroke();
      bakedGlow(ctx, -rr2 * 0.7, ry, 6, p.elec, 0.6);
      fillEllipse(ctx, -rr2 * 0.7, ry, 1.4, 1.4, p.elecHot);
    }
    arcLine(ctx, 7, -56, 18, -64, alpha(p.elec, 0.85), 1.3, 3);
    arcLine(ctx, -7, -54, -17, -60, alpha(p.elec, 0.65), 1.1, 7);
    bakedGlow(ctx, 0, -58, 20, p.elec, 0.42);
    softBlob(ctx, 2, 21, 22, 6, ST.snowHi, 0.7);
    return;
  }

  if (A) {
    // Tempest Crown: gilded column, pronged crown, halos, orbiting orbs
    stoneDrum(ctx, 4, -18, 23, { inlay: p.gold, courses: 3 });
    groundingPylon(ctx, -29, 12, 34, p);
    groundingPylon(ctx, 29, 12, 34, p);
    cable(ctx, [-27, 8, -20, -2, -11, -8, -8, -22], '#1a1c26', p.copperDark);
    cable(ctx, [27, 8, 20, -2, 11, -8, 8, -22], '#1a1c26', p.copperDark);
    // gilded column
    fillPoly(ctx, [-6.4, -12, -4.6, -54, 4.6, -54, 6.4, -12], linearGrad(ctx, -6.4, 0, 6.4, 0, [
      [0, p.steelHi],
      [0.4, p.steelMid],
      [1, p.steelDark],
    ]));
    for (const yy of [-24, -32, -40, -48]) {
      ctx.fillStyle = p.gold;
      ctx.beginPath();
      rr(ctx, -6.4, yy, 12.8, 3, 1.4);
      ctx.fill();
      ctx.fillStyle = alpha(p.goldHi, 0.85);
      ctx.beginPath();
      rr(ctx, -6.4, yy, 12.8, 1, 0.6);
      ctx.fill();
    }
    for (const yy of [-28, -36, -44]) runeGlyph(ctx, 0, yy, 2.8, alpha(p.elecHot, 0.9), 'star');
    // coil base
    coil(ctx, 0, -22, 15, 5.4, p);
    // floating halo
    ctx.strokeStyle = alpha(p.gold, 0.9);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, -64, 27, 11, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = alpha(p.goldHi, 0.9);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(0, -65.4, 27, 11, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    bakedGlow(ctx, 0, -64, 40, p.elec, 0.22);
    // crown prongs
    const prongs: Array<[number, number, number]> = [
      [-15, -58, -20],
      [-8, -64, -24],
      [0, -66, -27],
      [8, -64, -24],
      [15, -58, -20],
    ];
    for (const [px, py, tip] of prongs) {
      fillPoly(ctx, [px - 3.6, py, px + 3.6, py, px + Math.sign(px || 1) * 2, tip, px, tip - 5], linearGrad(ctx, px - 4, py, px + 4, tip, [
        [0, p.goldHi],
        [0.45, p.gold],
        [1, p.goldDark],
      ]));
      fillEllipse(ctx, px + Math.sign(px || 1) * 2, tip - 4, 2.8, 2.8, p.elecHot);
      bakedGlow(ctx, px + Math.sign(px || 1) * 2, tip - 4, 11, p.elec, 0.8);
    }
    // small orbiting charge orbs
    for (const [ox, oy, r] of [[-24, -48, 3.2], [23, -54, 2.8], [-15, -74, 2.4], [16, -76, 2.4]] as Array<[number, number, number]>) {
      bakedGlow(ctx, ox, oy, 12, p.elec, 0.7);
      fillEllipse(ctx, ox, oy, r, r, p.elecHot);
      fillEllipse(ctx, ox, oy, r * 0.5, r * 0.5, '#ffffff');
    }
    arcLine(ctx, -12, -72, -24, -82, alpha(p.elec, 0.9), 1.4, 6);
    arcLine(ctx, 12, -72, 25, -80, alpha(p.elec, 0.75), 1.2, 9);
    softBlob(ctx, 2, 21, 24, 6, ST.snowHi, 0.72);
    return;
  }

  if (B) {
    // Stormbreaker: heavy dark anchor-spire
    stoneDrum(ctx, 4, -16, 25, { inlay: p.gold, courses: 3 });
    // gold inlaid band on drum
    ctx.strokeStyle = alpha(p.gold, 0.85);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -8, 22, 9, 0, 0.12, Math.PI - 0.12);
    ctx.stroke();
    groundingPylon(ctx, -30, 12, 30, p);
    groundingPylon(ctx, 30, 12, 32, p);
    // winch with chain (left)
    softBlob(ctx, -22, -11, 16, 12, '#02050c', 0.6);
    fillEllipse(ctx, -22, -12, 12, 11, p.steelDeep);
    fillEllipse(ctx, -22, -13, 11, 10, linearGrad(ctx, -33, -23, -11, -3, [
      [0, p.steelHi],
      [0.45, p.steelMid],
      [1, p.steelDark],
    ]));
    ctx.strokeStyle = alpha(p.gold, 0.9);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-22, -13, 8, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      ctx.beginPath();
      ctx.moveTo(-22, -13);
      ctx.lineTo(-22 + Math.cos(a) * 7.4, -13 + Math.sin(a) * 6.8);
      ctx.stroke();
    }
    fillEllipse(ctx, -22, -13, 3, 3, p.goldHi);
    // heavy chain from winch around the column
    ctx.strokeStyle = '#d9c082';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([3.4, 2.2]);
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.quadraticCurveTo(2, 6, 16, 6);
    ctx.stroke();
    ctx.setLineDash([]);
    // column
    fillPoly(ctx, [-7, -12, -5.4, -58, 5.4, -58, 7, -12], linearGrad(ctx, -7, 0, 7, 0, [
      [0, p.steelHi],
      [0.36, p.steelMid],
      [1, p.steelDark],
    ]));
    ctx.strokeStyle = 'rgba(3,6,11,0.85)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    for (const yy of [-22, -34, -46]) {
      ctx.fillStyle = p.gold;
      ctx.beginPath();
      rr(ctx, -6.8, yy, 13.6, 3.2, 1.4);
      ctx.fill();
      ctx.fillStyle = alpha(p.goldHi, 0.85);
      ctx.beginPath();
      rr(ctx, -6.8, yy, 13.6, 1.1, 0.6);
      ctx.fill();
    }
    for (const yy of [-28, -40, -52]) runeGlyph(ctx, 0, yy, 3, alpha(p.goldHi, 0.95), 'diamond');
    // coil ring at the bottom
    coil(ctx, 0, -19, 15, 5.2, p);
    // chains hanging down both sides
    for (const s of [-1, 1]) {
      ctx.strokeStyle = '#bca470';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([2.6, 2]);
      ctx.beginPath();
      ctx.moveTo(s * 8, -50);
      ctx.quadraticCurveTo(s * 18, -38, s * 14, -26);
      ctx.stroke();
      ctx.setLineDash([]);
      fillEllipse(ctx, s * 14, -25, 2.2, 2.6, p.goldDark);
    }
    // rune band on the plinth front
    runeGlyph(ctx, 0, 17, 4.4, alpha(p.gold, 0.85), 'trident');
    bakedGlow(ctx, 0, 17, 14, p.gold, 0.3);
    bakedGlow(ctx, 0, -60, 22, p.elec, 0.42);
    softBlob(ctx, 2, 21, 24, 6, ST.snowHi, 0.72);
    return;
  }

  // ---- Tier 3: Tempest Spire -----------------------------------------
  stoneDrum(ctx, 4, -20, 25, { inlay: p.inlay, courses: 3 });
  groundingPylon(ctx, -29, 12, 30, p);
  groundingPylon(ctx, 29, 12, 28, p);
  cable(ctx, [-27, 8, -20, -2, -12, -8, -9, -24], '#151b25', p.copperDark);
  cable(ctx, [27, 8, 20, -2, 12, -8, 9, -24], '#151b25', p.copperDark);
  // column
  fillPoly(ctx, [-6.4, -12, -4.4, -62, 4.4, -62, 6.4, -12], linearGrad(ctx, -6.4, 0, 6.4, 0, [
    [0, p.steelHi],
    [0.38, p.steelMid],
    [1, p.steelDark],
  ]));
  ctx.strokeStyle = 'rgba(4,7,12,0.82)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  for (const yy of [-30, -44]) {
    runeGlyph(ctx, 0, yy, 3.2, alpha(p.inlay, 0.95), yy === -30 ? 'diamond' : 'star');
    bakedGlow(ctx, 0, yy, 11, p.elec, 0.42);
  }
  // coils stack
  coil(ctx, 0, -23, 15, 5.2, p);
  coil(ctx, 0, -31, 13.4, 4.6, p);
  // big floating rings
  const rings: Array<[number, number]> = [
    [-42, 26],
    [-51, 22],
    [-60, 17],
  ];
  for (const [ry, rr2] of rings) {
    ctx.strokeStyle = alpha(p.steelHi, 0.88);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, ry, rr2, rr2 * 0.32, 0, Math.PI * 0.06, Math.PI * 0.94);
    ctx.stroke();
    ctx.strokeStyle = alpha(p.steelDeep, 0.9);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, ry + 1.4, rr2, rr2 * 0.32, 0, Math.PI * 0.06, Math.PI * 0.94);
    ctx.stroke();
    for (const s of [-1, 1]) {
      bakedGlow(ctx, s * rr2 * 0.92, ry + 2, 8, p.elec, 0.78);
      fillEllipse(ctx, s * rr2 * 0.92, ry + 2, 1.8, 1.8, p.elecHot);
      fillEllipse(ctx, s * rr2 * 0.92, ry + 2, 2.6, 2.6, alpha(p.gold, 0.0));
    }
  }
  // crown prongs
  for (const [px, tip] of [[-8, -72], [0, -78], [8, -72]] as Array<[number, number]>) {
    fillPoly(ctx, [px - 3, -62, px + 3, -62, px + Math.sign(px || 1) * 1.6, tip, px, tip - 4], linearGrad(ctx, px - 3, -62, px + 3, tip, [
      [0, p.steelHi],
      [0.5, p.steelMid],
      [1, p.steelDark],
    ]));
    fillEllipse(ctx, px + Math.sign(px || 1) * 1.6, tip - 3, 2.4, 2.4, p.gold);
    bakedGlow(ctx, px + Math.sign(px || 1) * 1.6, tip - 3, 10, p.elec, 0.8);
  }
  bakedGlow(ctx, 0, -68, 28, p.elec, 0.42);
  arcLine(ctx, -8, -72, -20, -82, alpha(p.elec, 0.9), 1.4, 5);
  arcLine(ctx, 9, -70, 22, -80, alpha(p.elec, 0.8), 1.3, 8);
  arcLine(ctx, 22, -72, 28, -64, alpha(p.elec, 0.6), 1.1, 11);
  softBlob(ctx, 2, 21, 24, 6, ST.snowHi, 0.74);
  void timberPost;
}

/* ------------------------------------------------------------------ */
/* Head                                                                */
/* ------------------------------------------------------------------ */

function drawHead(ctx: CanvasRenderingContext2D, tier: TierKey): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  const p = stormPal(tier);
  if (B) {
    // Stormbreaker: great thunder spear
    bakedGlow(ctx, 18, 0, 40, p.elec, 0.36);
    // rear counterweight
    fillEllipse(ctx, -16, 0, 8.4, 8.4, p.steelDeep);
    fillEllipse(ctx, -16, -0.6, 7, 7, linearGrad(ctx, -23, -8, -9, 8, [
      [0, p.steelHi],
      [0.5, p.steelMid],
      [1, p.steelDark],
    ]));
    fillEllipse(ctx, -16, -0.6, 3, 3, p.gold);
    // shaft
    fillPoly(ctx, [-10, -4.6, 6, -5.4, 6, 5.4, -10, 4.6], linearGrad(ctx, 0, -5.4, 0, 5.4, [
      [0, p.steelHi],
      [0.4, p.steelMid],
      [1, p.steelDark],
    ]));
    // barbs behind the blade
    fillPoly(ctx, [8, -6, 23, -17.4, 19, -6.6, 14, -5.2], linearGrad(ctx, 8, -17, 20, -5, [
      [0, p.steelHi],
      [0.55, p.steelMid],
      [1, p.steelDark],
    ]));
    fillPoly(ctx, [8, 6, 23, 17.4, 19, 6.6, 14, 5.2], linearGrad(ctx, 8, 17, 20, 5, [
      [0, p.steelMid],
      [1, p.steelDark],
    ]));
    // great blade
    fillPoly(
      ctx,
      [4, -4.6, 16, -7.4, 26, -10.4, 34, -9.4, 51, 0, 34, 9.4, 26, 10.4, 16, 7.4, 4, 4.6],
      linearGrad(ctx, 4, -10, 48, 9, [
        [0, '#eaf5ff'],
        [0.28, p.steelHi],
        [0.58, p.steelMid],
        [1, p.steelDark],
      ]),
    );
    ctx.strokeStyle = alpha('#0a1424', 0.85);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // gold fuller
    ctx.strokeStyle = p.gold;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(43, 0);
    ctx.stroke();
    ctx.strokeStyle = alpha(p.goldHi, 0.9);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(11, -0.9);
    ctx.lineTo(41, -0.9);
    ctx.stroke();
    runeGlyph(ctx, 27, 0, 3.4, alpha('#1a2c48', 0.9), 'arrow');
    // electric edge
    arcLine(ctx, 30, -8.6, 48, -1, alpha(p.elecHot, 0.9), 1.2, 4);
    arcLine(ctx, 28, 8.2, 46, 1.6, alpha(p.elec, 0.85), 1.2, 7);
    arcLine(ctx, 12, -9, 22, -15, alpha(p.elec, 0.8), 1.3, 9);
    arcLine(ctx, 8, 9, 18, 15, alpha(p.elec, 0.7), 1.2, 12);
    // crossguard
    fillPoly(ctx, [0, -11.6, 7, -4.6, 9.4, 0, 7, 4.6, 0, 11.6, -3.6, 4, -3.6, -4], linearGrad(ctx, -4, -11, 9, 11, [
      [0, p.goldHi],
      [0.5, p.gold],
      [1, p.goldDark],
    ]));
    sparkle(ctx, 51, 0, 6.4, 0.2, 0.2);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
    return;
  }

  const big = lvl >= 3 || A;
  const orbR = A ? 9.4 : lvl >= 3 ? 8 : lvl === 2 ? 6.6 : 5.4;

  // rod behind the orb
  fillPoly(ctx, [-12, -3, 6, -4.4, 6, 4.4, -12, 3], linearGrad(ctx, 0, -4.4, 0, 4.4, [
    [0, p.steelHi],
    [0.42, p.steelMid],
    [1, p.steelDark],
  ]));
  ctx.strokeStyle = 'rgba(3,6,11,0.85)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // copper collar
  fillEllipse(ctx, -4, 0, 3.6, 5.6, p.copperDark);
  fillEllipse(ctx, -4.6, -0.6, 2.6, 4, p.copper);

  // crown/prongs fork
  const forkX = orbR + 4;
  for (const s of [-1, 1]) {
    fillPoly(
      ctx,
      [orbR * 0.5, s * (orbR * 0.62), forkX + 4, s * (orbR + 5.4), forkX + 9, s * (orbR + 4.2), forkX + 1.4, s * (orbR * 0.34)],
      linearGrad(ctx, orbR, s * orbR, forkX + 8, s * (orbR + 6), [
        [0, A ? p.goldHi : p.steelHi],
        [0.5, A ? p.gold : p.steelMid],
        [1, A ? p.goldDark : p.steelDark],
      ]),
    );
    fillEllipse(ctx, forkX + 8, s * (orbR + 4.2), 2.2, 2.2, p.elecHot);
    bakedGlow(ctx, forkX + 8, s * (orbR + 4.2), 11, p.elec, 0.8);
  }
  if (A) {
    // halo ring around the orb
    ctx.strokeStyle = alpha(p.gold, 0.92);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(1, 0, 19, 12, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = alpha(p.elecHot, 0.8);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(1, 0, 19, 12, 0, Math.PI * 1.05, Math.PI * 1.9);
    ctx.stroke();
    // extra crown spikes
    for (const s of [-1, 1]) {
      fillPoly(ctx, [2, s * 9, 8, s * 17, 11, s * 14.4, 8, s * 7], p.gold);
    }
    // orbiting motes
    for (const [mx, my] of [[-14, -12], [15, 12], [-11, 13], [17, -11]] as Array<[number, number]>) {
      bakedGlow(ctx, mx, my, 9, p.elec, 0.8);
      fillEllipse(ctx, mx, my, 1.7, 1.7, p.elecHot);
    }
  } else if (big) {
    // Tempest spire: floating ring
    ctx.strokeStyle = alpha(p.gold, 0.9);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(1, 0, 17, 9.4, 0, 0.2, Math.PI * 1.75);
    ctx.stroke();
    bakedGlow(ctx, -13, -8, 8, p.elec, 0.75);
    fillEllipse(ctx, -13, -8, 1.8, 1.8, p.elecHot);
  }

  // the charge orb
  bakedGlow(ctx, 3, 0, 26, p.elec, 0.8);
  const og = ctx.createRadialGradient(1, -1.6, 0.4, 3, 0, orbR + 1.4);
  og.addColorStop(0, '#ffffff');
  og.addColorStop(0.34, p.elecHot);
  og.addColorStop(0.62, p.elec);
  og.addColorStop(1, alpha(p.elec, 0));
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.arc(3, 0, orbR + 1.4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = alpha('#ffffff', 0.7);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(3, 0, orbR * 0.72, 0, TAU);
  ctx.stroke();

  // crackling arcs
  arcLine(ctx, 3, -orbR, 17, -orbR - 10, alpha(p.elecHot, 0.95), 1.5, lvl + 1);
  arcLine(ctx, 4, orbR, 18, orbR + 8, alpha(p.elec, 0.9), 1.3, lvl + 4);
  arcLine(ctx, -orbR, -2, -orbR - 10, -9, alpha(p.elec, 0.7), 1.1, 7);
  if (big) {
    arcLine(ctx, orbR, 2, orbR + 12, -6, alpha(p.elecHot, 0.85), 1.2, 12);
  }
  sparkle(ctx, 3, 0, orbR + 5, 0.2, 0.18);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();
  // stray motes
  fillEllipse(ctx, 22, -12, 1.3, 1.3, alpha(p.elec, 0.85));
  fillEllipse(ctx, 25, 8, 1, 1, alpha(p.elec, 0.65));
  fillEllipse(ctx, 15, 14, 1.1, 1.1, alpha(p.elec, 0.55));
}

export const stormArt: FamilyArt = {
  pivot: {
    1: { x: 0, y: -52 },
    2: { x: 0, y: -58 },
    3: { x: 0, y: -68 },
    '4a': { x: 0, y: -72 },
    '4b': { x: 0, y: -62 },
  },
  headMode: 'aim',
  drawBase,
  drawHead,
};
