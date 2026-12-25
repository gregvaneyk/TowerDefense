/**
 * Runeward — gilded standing stones that lend their strength to nearby towers.
 * No attack: a warm, steady presence.
 * Mastery A (Warbanner): a crimson-gold war standard raised between crossed spears.
 * Mastery B (Timeglass): a floating hourglass over a clockwork rune-circle.
 */
import type { FamilyArt } from './types';
import {
  ST,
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
import { softBlob } from '../terrain';

interface WardPal {
  stoneHi: string;
  stoneMid: string;
  stoneDark: string;
  gold: string;
  goldHi: string;
  goldDark: string;
  inlay: string;
  clothA: string;
  clothB: string;
  clothHi: string;
  accent: string;
}

function wardPal(tier: TierKey): WardPal {
  if (tier === '4a') {
    return {
      stoneHi: '#e0d2b4',
      stoneMid: '#95845f',
      stoneDark: '#473c2b',
      gold: '#f7cd76',
      goldHi: '#fff2ca',
      goldDark: '#8f6427',
      inlay: '#ffd98a',
      clothA: '#d0554b',
      clothB: '#7c2429',
      clothHi: '#f08a6e',
      accent: '#ffe6a8',
    };
  }
  if (tier === '4b') {
    return {
      stoneHi: '#cbd8e8',
      stoneMid: '#71849c',
      stoneDark: '#2b3a50',
      gold: '#f4c978',
      goldHi: '#fff0c6',
      goldDark: '#8f6427',
      inlay: '#ffe09a',
      clothA: '#3f6c9a',
      clothB: '#173350',
      clothHi: '#7fb2dd',
      accent: '#aee8ff',
    };
  }
  const lvl = levelOf(tier);
  return {
    stoneHi: '#e6d7b8',
    stoneMid: lvl >= 3 ? '#a08d66' : '#988664',
    stoneDark: '#4b3f2d',
    gold: lvl >= 2 ? '#f4c56a' : '#e2b667',
    goldHi: '#fff0c6',
    goldDark: '#8f6427',
    inlay: '#ffd98a',
    clothA: '#a84a44',
    clothB: '#5a2224',
    clothHi: '#e48b70',
    accent: '#ffe6a8',
  };
}

function goldBrazier(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, p: WardPal): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  fillEllipse(ctx, 2, 3.4, 10, 5.4, 'rgba(2,4,8,0.62)');
  fillEllipse(ctx, 0, 2.4, 9, 4.6, ST.snowLight);
  fillEllipse(ctx, -1.6, 1.6, 6.4, 3, ST.snowHi);
  // pedestal
  ctx.fillStyle = p.stoneDark;
  ctx.beginPath();
  rr(ctx, -5, -6, 10, 10, 2.2);
  ctx.fill();
  ctx.fillStyle = p.stoneMid;
  ctx.beginPath();
  rr(ctx, -5, -7, 10, 4, 2);
  ctx.fill();
  // gold bowl
  fillPoly(ctx, [-8.4, -15, 8.4, -15, 5.4, -7, -5.4, -7], linearGrad(ctx, -8, -15, 8, -7, [
    [0, p.goldHi],
    [0.35, p.gold],
    [0.8, p.goldDark],
    [1, '#3a2810'],
  ]));
  fillPoly(ctx, [-8.4, -15, 8.4, -15, 7.4, -12.4, -7.4, -12.4], p.goldHi);
  fillEllipse(ctx, 0, -14.4, 6, 2.2, '#ffb65e');
  fillEllipse(ctx, -0.8, -15, 3, 1.2, '#fff2c6');
  ctx.strokeStyle = p.goldDark;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-7.4, -14);
  ctx.quadraticCurveTo(-12, -18, -11, -24);
  ctx.moveTo(7.4, -14);
  ctx.quadraticCurveTo(12, -18, 11, -24);
  ctx.stroke();
  fillEllipse(ctx, -11, -24.6, 2, 2, p.gold);
  fillEllipse(ctx, 11, -24.6, 2, 2, p.gold);
  bakedGlow(ctx, 0, -17, 20, '#ffb066', 0.62);
  ctx.restore();
}

function runeMonolith(
  ctx: CanvasRenderingContext2D,
  x: number,
  yBase: number,
  w: number,
  h: number,
  p: WardPal,
  opts: { crown?: boolean; level?: number; tilt?: number; glow?: number } = {},
): void {
  const crown = opts.crown ?? false;
  const tilt = opts.tilt ?? 0;
  ctx.save();
  ctx.translate(x, yBase);
  ctx.rotate(tilt);
  softBlob(ctx, w * 0.4, 5, w * 1.6, w * 0.7, '#02050c', 0.66);
  // snow foot
  fillEllipse(ctx, 0, 2.4, w * 0.9, w * 0.34, ST.snowLight);
  fillEllipse(ctx, -w * 0.22, -0.2, w * 0.66, w * 0.26, ST.snowHi);
  // plinth block
  ctx.fillStyle = p.stoneDark;
  ctx.beginPath();
  rr(ctx, -w * 0.72, -h * 0.1, w * 1.44, h * 0.12 + 4, 2.4);
  ctx.fill();
  ctx.fillStyle = p.stoneMid;
  ctx.beginPath();
  rr(ctx, -w * 0.68, -h * 0.14, w * 1.36, h * 0.09, 2);
  ctx.fill();
  // gold stud on plinth
  fillEllipse(ctx, 0, -h * 0.08, w * 0.14, w * 0.1, p.gold);
  fillEllipse(ctx, -w * 0.03, -h * 0.085, w * 0.06, w * 0.045, p.goldHi);

  // slab silhouette
  const top = -h;
  const pts: number[] = crown
    ? [
        -w * 0.54,
        -h * 0.12,
        -w * 0.48,
        -h * 0.76,
        -w * 0.34,
        -h * 0.88,
        -w * 0.36,
        top + h * 0.06,
        -w * 0.2,
        top - h * 0.02,
        -w * 0.08,
        top + h * 0.05,
        0,
        top - h * 0.03,
        w * 0.08,
        top + h * 0.05,
        w * 0.2,
        top - h * 0.02,
        w * 0.36,
        top + h * 0.06,
        w * 0.34,
        -h * 0.88,
        w * 0.48,
        -h * 0.76,
        w * 0.54,
        -h * 0.12,
      ]
    : [
        -w * 0.54,
        -h * 0.12,
        -w * 0.48,
        -h * 0.72,
        -w * 0.38,
        -h * 0.82,
        -w * 0.3,
        top + h * 0.08,
        -w * 0.1,
        top + h * 0.02,
        w * 0.06,
        top,
        w * 0.2,
        top + h * 0.09,
        w * 0.34,
        top + h * 0.05,
        w * 0.46,
        -h * 0.72,
        w * 0.54,
        -h * 0.12,
      ];
  // dark outline/backing
  ctx.save();
  ctx.translate(1.2, 1.6);
  fillPoly(ctx, pts, '#15110c');
  ctx.restore();
  fillPoly(ctx, pts, linearGrad(ctx, -w * 0.6, 0, w * 0.6, 0, [
    [0, p.stoneHi],
    [0.3, p.stoneMid],
    [0.72, p.stoneDark],
    [1, '#231c13'],
  ]));
  ctx.strokeStyle = 'rgba(12,9,5,0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // left facet light
  fillPoly(ctx, [-w * 0.46, -h * 0.2, -w * 0.42, -h * 0.72, -w * 0.3, top + h * 0.1, -w * 0.16, -h * 0.2], alpha(p.stoneHi, 0.3));
  // gold edge inlay
  ctx.strokeStyle = alpha(p.gold, 0.8);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-w * 0.34, -h * 0.2);
  ctx.lineTo(-w * 0.34, -h * 0.8);
  ctx.lineTo(-w * 0.2, -h * 0.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w * 0.34, -h * 0.2);
  ctx.lineTo(w * 0.34, -h * 0.8);
  ctx.stroke();

  // rune column
  const glow = opts.glow ?? 1;
  const gx = 0;
  const gy0 = -h * 0.68;
  const gy1 = -h * 0.34;
  const size = Math.min(w * 0.24, h * 0.08);
  runeGlyph(ctx, gx, gy0, size * 1.05, alpha(p.goldHi, 0.98), 'star');
  runeGlyph(ctx, gx, (gy0 + gy1) / 2, size * 0.9, alpha(p.goldHi, 0.95), 'diamond');
  runeGlyph(ctx, gx, gy1, size * 1.1, alpha(p.goldHi, 0.95), 'arrow');
  // side rune ticks
  ctx.strokeStyle = alpha(p.gold, 0.8);
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    const yy = gy0 + ((gy1 - gy0) * (i + 0.5)) / 3;
    ctx.beginPath();
    ctx.moveTo(-w * 0.26, yy);
    ctx.lineTo(-w * 0.19, yy);
    ctx.moveTo(w * 0.19, yy);
    ctx.lineTo(w * 0.26, yy);
    ctx.stroke();
  }
  bakedGlow(ctx, 0, (gy0 + gy1) / 2, w * 1.5, p.inlay, 0.55 * glow);
  softBlob(ctx, 0, (gy0 + gy1) / 2, w * 0.8, h * 0.32, p.inlay, 0.26 * glow);

  // snow cap
  const cap = [
    -w * 0.44,
    -h * 0.78,
    -w * 0.34,
    -h * 0.87,
    -w * 0.28,
    top + h * 0.08,
    -w * 0.1,
    top + h * 0.02,
    w * 0.06,
    top - 1,
    w * 0.2,
    top + h * 0.1,
    w * 0.34,
    top + h * 0.05,
    w * 0.45,
    -h * 0.74,
    w * 0.26,
    -h * 0.7,
    w * 0.08,
    -h * 0.78,
    -w * 0.16,
    -h * 0.7,
  ];
  fillPoly(ctx, cap, linearGrad(ctx, -w * 0.4, top, w * 0.4, -h * 0.7, [
    [0, ST.snowHi],
    [0.6, ST.snowLight],
    [1, alpha(ST.snowMid, 0.9)],
  ]));
  // cracks
  ctx.strokeStyle = alpha('#1a140d', 0.6);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.28, -h * 0.24);
  ctx.lineTo(w * 0.16, -h * 0.32);
  ctx.lineTo(w * 0.22, -h * 0.42);
  ctx.stroke();
  ctx.restore();
}

function runeHalo(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, p: WardPal, strength = 1): void {
  softBlob(ctx, cx, cy, rx * 1.3, ry * 1.6, p.inlay, 0.24 * strength);
  ctx.save();
  ctx.strokeStyle = alpha(p.goldHi, 0.9);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.92, Math.PI * 1.72);
  ctx.stroke();
  ctx.strokeStyle = alpha(p.gold, 0.46);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.62);
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (0.98 + i * 0.16);
    sparkle(ctx, cx + Math.cos(a) * rx * 0.98, cy + Math.sin(a) * ry * 0.98, 2.8, a, 0.24);
    ctx.fillStyle = alpha(p.goldHi, 0.95);
    ctx.fill();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Base                                                                */
/* ------------------------------------------------------------------ */

function drawBase(ctx: CanvasRenderingContext2D, tier: TierKey): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  const p = wardPal(tier);

  softBlob(ctx, 4, 13, 54, 28, '#02050c', 0.72);
  plinth(ctx, 34, 17.5, 8, {
    inlay: p.gold,
    snow: 1,
    tint: [p.stoneHi, p.stoneMid, p.stoneDark],
    rim: alpha(p.goldHi, 0.65),
  });
  // warm bloom over the dais
  bakedGlow(ctx, 0, 2, 44, p.inlay, 0.22);

  if (A) {
    // ---- Warbanner ---------------------------------------------------
    // crossed spears behind the standard
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(13 * s, 2);
      ctx.rotate(s * -0.62);
      // shaft
      ctx.fillStyle = '#3a2b1f';
      ctx.beginPath();
      rr(ctx, -2, -58, 4, 64, 1.6);
      ctx.fill();
      ctx.fillStyle = linearGrad(ctx, -2, 0, 2, 0, [
        [0, '#b58c5e'],
        [0.5, '#7a5a3a'],
        [1, '#3a2a1c'],
      ]);
      ctx.beginPath();
      rr(ctx, -1.4, -58, 2.8, 64, 1.2);
      ctx.fill();
      // steel leaf spearhead
      fillPoly(ctx, [-5.4, -58, 0, -76, 5.4, -58, 0, -52], linearGrad(ctx, -5, -76, 5, -52, [
        [0, '#f4fbff'],
        [0.45, '#a9bdd2'],
        [1, '#475c74'],
      ]));
      ctx.strokeStyle = 'rgba(8,12,18,0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // gold collar + red pennant
      fillEllipse(ctx, 0, -56, 4.2, 2.6, p.gold);
      fillPoly(ctx, [2, -53, 15, -50, 11, -45, 17, -40, 3, -42], linearGrad(ctx, 2, -53, 16, -40, [
        [0, p.clothA],
        [0.6, p.clothB],
        [1, '#2b0c0e'],
      ]));
      ctx.restore();
    }
    // central standard pole
    ctx.fillStyle = '#241b14';
    ctx.beginPath();
    rr(ctx, 2, -50, 5, 58, 2);
    ctx.fill();
    ctx.fillStyle = linearGrad(ctx, 2, 0, 7, 0, [
      [0, '#e6c08a'],
      [0.45, '#8f6a3e'],
      [1, '#3a2a1c'],
    ]);
    ctx.beginPath();
    rr(ctx, 2.8, -50, 3.4, 58, 1.6);
    ctx.fill();
    // gold finial
    fillEllipse(ctx, 4.5, -53, 5.4, 5.4, p.goldDark);
    fillEllipse(ctx, 4, -53.6, 4, 4, p.gold);
    fillEllipse(ctx, 3.2, -54.6, 1.8, 1.8, p.goldHi);
    bakedGlow(ctx, 4.5, -53, 18, p.inlay, 0.7);
    sparkle(ctx, 4.5, -53, 9, 0.2, 0.2);
    ctx.fillStyle = 'rgba(255,246,214,0.95)';
    ctx.fill();
    // crossbar
    ctx.fillStyle = '#3a2b1f';
    ctx.beginPath();
    rr(ctx, -22, -43, 48, 4.2, 2);
    ctx.fill();
    ctx.fillStyle = linearGrad(ctx, 0, -43, 0, -39, [
      [0, '#e6c08a'],
      [1, '#5a4228'],
    ]);
    ctx.beginPath();
    rr(ctx, -22, -43, 48, 2.2, 1.1);
    ctx.fill();
    for (const ex of [-22, 25.6]) {
      fillEllipse(ctx, ex, -41, 3.4, 3.4, p.gold);
      fillEllipse(ctx, ex - 0.7, -41.8, 1.5, 1.5, p.goldHi);
    }
    // small shield at the foot
    ctx.save();
    ctx.translate(17, 9);
    softBlob(ctx, 2, 3, 14, 9, '#02050c', 0.55);
    fillEllipse(ctx, 0, 0, 10.6, 10.4, p.goldDark);
    fillEllipse(ctx, 0, -0.6, 9, 8.8, linearGrad(ctx, -8, -8, 8, 8, [
      [0, '#e46a58'],
      [0.5, p.clothA],
      [1, p.clothB],
    ]));
    fillEllipse(ctx, 0, -0.8, 3.6, 3.6, p.gold);
    star4(ctx, 0, -0.8, 6.2, p.goldHi);
    ctx.restore();
    // braziers
    goldBrazier(ctx, -28, 13, 1.03, p);
    goldBrazier(ctx, 30, 15, 0.92, p);
    // snow
    softBlob(ctx, 0, 21, 26, 6, ST.snowHi, 0.65);
    softBlob(ctx, -24, 19, 10, 4.4, ST.snowHi, 0.82);
    return;
  }

  if (B) {
    // ---- Timeglass ---------------------------------------------------
    // clock-face inlay: concentric rings, ticks, cardinal studs
    ctx.save();
    ctx.translate(0, 7);
    ctx.scale(1, 0.52);
    const R = 27;
    ctx.strokeStyle = alpha(p.goldHi, 0.92);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = alpha(p.gold, 0.62);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, R - 5, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, R - 12, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const isMajor = i % 6 === 0;
      ctx.strokeStyle = alpha(isMajor ? p.goldHi : p.gold, isMajor ? 0.95 : 0.62);
      ctx.lineWidth = isMajor ? 2.8 : 1.3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (R - (isMajor ? 8 : 5.4)), Math.sin(a) * (R - (isMajor ? 8 : 5.4)));
      ctx.lineTo(Math.cos(a) * (R - 2.4), Math.sin(a) * (R - 2.4));
      ctx.stroke();
    }
    // clock hands
    ctx.strokeStyle = alpha(p.goldHi, 0.95);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(9, -13);
    ctx.moveTo(0, 0);
    ctx.lineTo(-4, -19);
    ctx.stroke();
    fillEllipse(ctx, 0, 0, 4, 4, p.goldHi);
    // hour marks: tiny cyan gems
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      bakedGlow(ctx, Math.cos(a) * R * 0.82, Math.sin(a) * R * 0.82, 7, p.accent, 0.8);
      fillEllipse(ctx, Math.cos(a) * R * 0.82, Math.sin(a) * R * 0.82, 2, 2, '#e8fbff');
    }
    ctx.restore();
    bakedGlow(ctx, 0, 8, 40, p.inlay, 0.32);

    // central pedestal
    softBlob(ctx, 2, 10, 22, 12, '#02050c', 0.6);
    fillEllipse(ctx, 0, 6, 18, 9, p.stoneDark);
    fillEllipse(ctx, 0, 4.6, 16, 7.8, linearGrad(ctx, -14, -3, 14, 12, [
      [0, p.stoneHi],
      [0.45, p.stoneMid],
      [1, p.stoneDark],
    ]));
    ctx.strokeStyle = alpha(p.goldHi, 0.9);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 4.6, 13, 6, 0, 0, TAU);
    ctx.stroke();
    fillEllipse(ctx, 0, 4.6, 5.4, 2.6, '#1b2535');
    fillEllipse(ctx, 0, 4.2, 4.2, 1.9, p.accent);
    bakedGlow(ctx, 0, 4, 18, p.accent, 0.7);

    // four small floating sand-gems & clock pillars
    for (const s of [-1, 1]) {
      // slim gold pillars with glowing caps
      const px = s * 24;
      softBlob(ctx, px + 2, 15, 10, 6, '#02050c', 0.55);
      fillEllipse(ctx, px, 13, 7.4, 4, p.stoneDark);
      fillEllipse(ctx, px, 12.2, 6.6, 3.4, p.stoneMid);
      ctx.fillStyle = linearGrad(ctx, px - 3, 0, px + 3, 0, [
        [0, p.goldHi],
        [0.5, p.gold],
        [1, p.goldDark],
      ]);
      ctx.beginPath();
      rr(ctx, px - 2.6, -8, 5.2, 21, 2);
      ctx.fill();
      fillEllipse(ctx, px, -9, 4.4, 4.4, p.gold);
      fillEllipse(ctx, px - 0.8, -10, 2.2, 2.2, p.goldHi);
      bakedGlow(ctx, px, -11, 14, p.accent, 0.75);
      fillEllipse(ctx, px, -12.6, 2.8, 2.8, '#e8fbff');
      fillEllipse(ctx, px, -12.6, 1.4, 1.4, '#ffffff');
    }
    // brass gear half-buried at the foot
    ctx.save();
    ctx.translate(-10, 15);
    ctx.strokeStyle = p.gold;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
      ctx.lineTo(Math.cos(a) * 8.6, Math.sin(a) * 8.6);
      ctx.stroke();
    }
    ctx.restore();
    // snow drifts
    softBlob(ctx, 14, 22, 22, 5.4, ST.snowHi, 0.72);
    softBlob(ctx, -24, 20, 11, 4.4, ST.snowHi, 0.85);
    softBlob(ctx, 28, 20, 9, 4, ST.snowLight, 0.8);
    return;
  }

  // ---- Core tiers ----------------------------------------------------
  if (lvl >= 3) {
    // High Runeward: three monoliths with a great halo
    runeHalo(ctx, 0, -52, 29, 26, p, 1);
    runeMonolith(ctx, -24, 14, 13, 36, p, { tilt: -0.08, glow: 0.85 });
    runeMonolith(ctx, 24, 14, 13, 34, p, { tilt: 0.08, glow: 0.85 });
    runeMonolith(ctx, 0, 16, 25, 68, p, { crown: true, glow: 1.15 });
    softBlob(ctx, 0, 22, 28, 6, ST.snowHi, 0.66);
    softBlob(ctx, -24, 20, 10, 4, ST.snowHi, 0.85);
    softBlob(ctx, 24, 20, 10, 4, ST.snowHi, 0.85);
    return;
  }

  if (lvl === 2) {
    runeHalo(ctx, 0, -48, 25, 22, p, 0.85);
    runeMonolith(ctx, -23, 14, 12, 28, p, { tilt: -0.07, glow: 0.8 });
    runeMonolith(ctx, 23, 14, 12, 27, p, { tilt: 0.07, glow: 0.8 });
    runeMonolith(ctx, 0, 16, 22, 58, p, { crown: true, glow: 1.05 });
    // little hanging gold ribbons
    cloth(ctx, [-30, -30, -22, -29, -23, -16, -25, -12, -27, -15, -31, -14], p.clothA, p.clothB, p.goldHi);
    cloth(ctx, [22, -29, 30, -30, 31, -14, 27, -15, 25, -12, 23, -16], p.clothA, p.clothB, p.goldHi);
    softBlob(ctx, 0, 22, 26, 6, ST.snowHi, 0.66);
    softBlob(ctx, -23, 20, 9, 4, ST.snowHi, 0.84);
    softBlob(ctx, 23, 20, 9, 4, ST.snowHi, 0.84);
    return;
  }

  // Tier 1: single rune monolith on a snowy dais
  runeHalo(ctx, 0, -42, 22, 19, p, 0.62);
  runeMonolith(ctx, -23, 13, 10, 18, p, { tilt: -0.09, glow: 0.7 });
  runeMonolith(ctx, 23, 13, 10, 17, p, { tilt: 0.09, glow: 0.7 });
  runeMonolith(ctx, 0, 16, 20, 48, p, { glow: 1.05 });
  softBlob(ctx, 0, 22, 25, 6, ST.snowHi, 0.68);
  softBlob(ctx, -23, 20, 8, 4, ST.snowHi, 0.86);
  softBlob(ctx, 22, 20, 8, 4, ST.snowHi, 0.84);
}

function star4(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  sparkle(ctx, x, y, r, 0, 0.24);
  ctx.fillStyle = color;
  ctx.fill();
}

/* ------------------------------------------------------------------ */
/* Heads                                                               */
/* ------------------------------------------------------------------ */

function drawHead(ctx: CanvasRenderingContext2D, tier: TierKey): void {
  const A = tier === '4a';
  const p = wardPal(tier);
  if (A) {
    // Warbanner cloth hanging from the crossbar (origin = centre of crossbar)
    // back ribbons
    fillPoly(ctx, [-4, -3, -20, 2, -27, 13, -19, 10, -23, 22, -12, 12, -7, 18, -3, 8], linearGrad(ctx, -27, 0, -3, 20, [
      [0, p.clothHi],
      [0.5, p.clothA],
      [1, p.clothB],
    ]));
    ctx.strokeStyle = alpha(p.gold, 0.85);
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // main banner
    const pts = [2, -1, 32, -1, 32, 31, 24, 24, 17, 39, 10, 25, 2, 33];
    bakedGlow(ctx, 17, 14, 36, p.inlay, 0.3);
    fillPoly(ctx, pts, linearGrad(ctx, 2, -1, 32, 36, [
      [0, p.clothHi],
      [0.32, p.clothA],
      [0.72, p.clothB],
      [1, '#380f13'],
    ]));
    ctx.strokeStyle = p.goldHi;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // inner gold border
    ctx.strokeStyle = alpha(p.gold, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(5, 2);
    ctx.lineTo(29, 2);
    ctx.lineTo(29, 27);
    ctx.moveTo(5, 2);
    ctx.lineTo(5, 29);
    ctx.stroke();
    // folds
    ctx.strokeStyle = alpha('#3a0c10', 0.5);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(12, 2);
    ctx.quadraticCurveTo(11, 16, 13, 29);
    ctx.moveTo(22, 2);
    ctx.quadraticCurveTo(23, 14, 21, 29);
    ctx.stroke();
    ctx.strokeStyle = alpha('#ffd9be', 0.35);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(8, 4);
    ctx.quadraticCurveTo(7, 16, 9, 28);
    ctx.stroke();
    // sigil: crowned bastion star
    bakedGlow(ctx, 17, 15, 16, '#ffe3a8', 0.5);
    ctx.strokeStyle = p.goldHi;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(17, 15, 7.6, 0, TAU);
    ctx.stroke();
    star4(ctx, 17, 15, 7.2, p.goldHi);
    fillEllipse(ctx, 17, 15, 2, 2, '#fffbe8');
    // small gold tassels at the top corners
    for (const tx of [2, 32]) {
      fillEllipse(ctx, tx, 0, 2.6, 2.6, p.gold);
      fillEllipse(ctx, tx - 0.5, -0.6, 1.2, 1.2, p.goldHi);
    }
    // snow on the top edge
    softBlob(ctx, 10, 1, 9, 2.6, ST.snowHi, 0.78);
    softBlob(ctx, 26, 1, 6, 2.2, ST.snowHi, 0.68);
    return;
  }

  // Timeglass: floating hourglass
  // outer orbit rings
  ctx.save();
  ctx.rotate(-0.22);
  ctx.strokeStyle = alpha(p.gold, 0.86);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 9.4, 0, 0.2, Math.PI * 1.74);
  ctx.stroke();
  ctx.strokeStyle = alpha(p.accent, 0.62);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 7.4, 0, Math.PI * 0.86, Math.PI * 1.9);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = 0.5 + i * 1.4;
    bakedGlow(ctx, Math.cos(a) * 22, Math.sin(a) * 8.4, 8, p.accent, 0.8);
    fillEllipse(ctx, Math.cos(a) * 22, Math.sin(a) * 8.4, 1.8, 1.8, '#e8fbff');
  }
  ctx.restore();

  bakedGlow(ctx, 0, 0, 32, p.accent, 0.44);
  // brass frame caps
  const capTop = -18;
  const capBot = 18;
  for (const [cy, dir] of [[capTop, -1], [capBot, 1]] as Array<[number, number]>) {
    fillEllipse(ctx, 0, cy, 10.6, 4, p.goldDark);
    fillEllipse(ctx, 0, cy - 0.4, 9.6, 3.4, linearGrad(ctx, -9, cy - 3, 9, cy + 3, [
      [0, p.goldHi],
      [0.45, p.gold],
      [1, p.goldDark],
    ]));
    fillEllipse(ctx, 0, cy - 0.8 * dir, 6, 1.8, alpha(p.goldHi, 0.8));
    // finial
    fillEllipse(ctx, 0, cy + dir * 5.4, 2.6, 2.6, p.gold);
    fillEllipse(ctx, -0.6, cy + dir * 5.4 - 0.6, 1.2, 1.2, p.goldHi);
  }
  // glass bulbs
  const glass = (flip: boolean): void => {
    ctx.save();
    if (flip) ctx.scale(1, -1);
    ctx.beginPath();
    ctx.moveTo(-8.6, -16.6);
    ctx.quadraticCurveTo(-9.4, -8, -2.4, 0);
    ctx.quadraticCurveTo(-1, 1, -1, 2);
    ctx.lineTo(1, 2);
    ctx.quadraticCurveTo(1, 1, 2.4, 0);
    ctx.quadraticCurveTo(9.4, -8, 8.6, -16.6);
    ctx.closePath();
    ctx.fillStyle = linearGrad(ctx, -9, -17, 9, 0, [
      [0, 'rgba(210,242,255,0.72)'],
      [0.5, 'rgba(120,190,230,0.34)'],
      [1, 'rgba(40,90,130,0.5)'],
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(238,250,255,0.85)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // glass highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-6.2, -14.4);
    ctx.quadraticCurveTo(-6.6, -8, -2.4, -2.6);
    ctx.stroke();
    ctx.restore();
  };
  glass(false);
  glass(true);
  // sand: upper bulb mostly full, stream, lower mound
  fillPoly(ctx, [-6.2, -6.6, 6.2, -6.6, 3, -1.4, 0.8, 0.8, -0.8, 0.8, -3, -1.4], linearGrad(ctx, 0, -7, 0, 1, [
    [0, '#fff2c2'],
    [0.5, p.gold],
    [1, p.goldDark],
  ]));
  fillEllipse(ctx, 0, -6.6, 6.2, 1.6, '#fff3c4');
  // falling sand stream
  ctx.strokeStyle = alpha('#fff0b8', 0.95);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.lineTo(0, 9);
  ctx.stroke();
  // lower mound
  fillPoly(ctx, [-7, 15.6, -4.4, 11.4, 0, 10.6, 4.4, 11.4, 7, 15.6], linearGrad(ctx, 0, 10, 0, 16, [
    [0, '#fff1be'],
    [0.5, p.gold],
    [1, p.goldDark],
  ]));
  fillEllipse(ctx, -1.6, 11, 2.6, 0.9, 'rgba(255,250,224,0.9)');
  // sand specks
  for (const [sx, sy] of [[-2, 4], [2.4, 6], [-1.2, 8.4], [1.6, 3.4]] as Array<[number, number]>) {
    fillEllipse(ctx, sx, sy, 0.8, 0.8, alpha('#fff1be', 0.9));
  }
  // brass side posts
  for (const s of [-1, 1]) {
    ctx.strokeStyle = p.goldDark;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(s * 9.4, -16.4);
    ctx.quadraticCurveTo(s * 12.6, 0, s * 9.4, 16.4);
    ctx.stroke();
    ctx.strokeStyle = p.goldHi;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(s * 9.4, -16.4);
    ctx.quadraticCurveTo(s * 12.6, 0, s * 9.4, 16.4);
    ctx.stroke();
  }
  sparkle(ctx, 0, -19.6, 5, 0.2, 0.2);
  ctx.fillStyle = 'rgba(255,251,232,0.95)';
  ctx.fill();
  // tiny hourglass glints
  sparkle(ctx, 15, -13, 2.4, 0.3, 0.22);
  ctx.fillStyle = alpha(p.accent, 0.9);
  ctx.fill();
  sparkle(ctx, -16, 11, 2, 0.6, 0.24);
  ctx.fill();
}

export const wardArt: FamilyArt = {
  pivot: {
    1: { x: 0, y: -44 },
    2: { x: 0, y: -50 },
    3: { x: 0, y: -56 },
    '4a': { x: 4.5, y: -41 },
    '4b': { x: 0, y: -64 },
  },
  headMode: 'sway',
  drawBase,
  drawHead,
};
