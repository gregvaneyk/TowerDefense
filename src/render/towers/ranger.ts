/**
 * Ranger's Roost — timber watch-perches and stone archer towers.
 * Mastery A (Moonstalker): moonlit silver-blue roof, crescent standard, glowing moon bow.
 * Mastery B (Windrunner): leaf-green & gold, streaming pennants, twin bows and a fan of arrows.
 */
import type { FamilyArt } from './types';
import {
  ST,
  softBlob,
  plinth,
  stoneDrum,
  timberPost,
  timberBeam,
  cloth,
  bakedGlow,
  brightDot,
  runeGlyph,
  alpha,
  fillEllipse,
  fillPoly,
  linearGrad,
  polygon,
  radialGrad,
  rr,
  sparkle,
  TAU,
  levelOf,
  type TierKey,
} from './prims';

interface Pal {
  roofHi: string;
  roofMid: string;
  roofLo: string;
  trim: string;
  cloakHi: string;
  cloakMid: string;
  cloakLo: string;
  bannerA: string;
  bannerB: string;
  bow: string;
  bowGlow: string;
}

function palFor(tier: TierKey): Pal {
  if (tier === '4a') {
    return {
      roofHi: '#5a7cab',
      roofMid: '#34527c',
      roofLo: '#172a47',
      trim: '#cfeeff',
      cloakHi: '#7f9bc8',
      cloakMid: '#405d8a',
      cloakLo: '#1d2e4d',
      bannerA: '#35558a',
      bannerB: '#16294b',
      bow: '#d9f4ff',
      bowGlow: '#8fdcff',
    };
  }
  if (tier === '4b') {
    return {
      roofHi: '#5fae7c',
      roofMid: '#357d56',
      roofLo: '#173f2d',
      trim: '#ffd98a',
      cloakHi: '#6fc48a',
      cloakMid: '#37815a',
      cloakLo: '#1a4632',
      bannerA: '#3d8f5c',
      bannerB: '#1b4a30',
      bow: '#f2e5bf',
      bowGlow: '#b8ffbe',
    };
  }
  const lvl = levelOf(tier);
  return {
    roofHi: lvl >= 3 ? '#438b78' : lvl === 2 ? '#3d8370' : '#3a7b68',
    roofMid: lvl >= 3 ? '#275a50' : '#245448',
    roofLo: '#102c2b',
    trim: lvl >= 2 ? '#f4c978' : '#c9a15c',
    cloakHi: lvl >= 3 ? '#5aa97e' : '#4b9570',
    cloakMid: lvl >= 3 ? '#2f6b51' : '#2a5e46',
    cloakLo: '#163528',
    bannerA: lvl >= 3 ? '#2e7356' : '#327053',
    bannerB: '#14382b',
    bow: '#d8b98a',
    bowGlow: '#b9f0c8',
  };
}

/* ------------------------------------------------------------------ */
/* Small parts                                                         */
/* ------------------------------------------------------------------ */

function leafSigil(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  runeGlyph(ctx, x, y, s, color, 'leaf');
  runeGlyph(ctx, x, y, s * 0.46, color, 'diamond');
}

function lantern(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1, color = '#ffc978'): void {
  // chain
  ctx.strokeStyle = '#2b2a2c';
  ctx.lineWidth = 1 * s;
  ctx.beginPath();
  ctx.moveTo(x, y - 6 * s);
  ctx.lineTo(x, y - 2 * s);
  ctx.stroke();
  // cage
  ctx.fillStyle = '#1b1712';
  ctx.beginPath();
  rr(ctx, x - 4 * s, y - 2 * s, 8 * s, 9 * s, 2 * s);
  ctx.fill();
  ctx.strokeStyle = '#8f6a35';
  ctx.lineWidth = 1.1 * s;
  ctx.stroke();
  // glass
  fillEllipse(ctx, x, y + 2.4 * s, 2.4 * s, 3.4 * s, color);
  fillEllipse(ctx, x - 0.3 * s, y + 2 * s, 1.1 * s, 1.8 * s, '#fff6d5');
  // cap
  fillPoly(ctx, [x - 5 * s, y - 2 * s, x, y - 6.6 * s, x + 5 * s, y - 2 * s], '#2a2622');
  // bracket
  bakedGlow(ctx, x, y + 2 * s, 17 * s, color, 0.55);
}

function pennant(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  h: number,
  colA: string,
  colB: string,
  trim: string,
): void {
  const pts = [
    x,
    y,
    x + len * 0.28,
    y - h * 0.16,
    x + len * 0.58,
    y + h * 0.08,
    x + len * 0.84,
    y - h * 0.1,
    x + len,
    y + h * 0.14,
    x + len * 0.84,
    y + h * 0.62,
    x + len * 0.56,
    y + h * 0.8,
    x + len * 0.28,
    y + h * 1.12,
    x,
    y + h,
  ];
  fillPoly(ctx, pts, linearGrad(ctx, x, y, x + len, y + h, [
    [0, colA],
    [0.6, colB],
    [1, colB],
  ]));
  ctx.strokeStyle = alpha(trim, 0.85);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + h * 0.3);
  ctx.lineTo(x + len * 0.55, y + h * 0.42);
  ctx.lineTo(x + len * 0.82, y + h * 0.32);
  ctx.stroke();
}

/** Curved, upturned canopy roof seen from above. */
function canopy(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  ridgeY: number,
  eaveY: number,
  p: Pal,
  upturn = 6,
): void {
  // soft shadow under the eaves
  softEaveShadow(ctx, halfW, eaveY);
  const pts = [
    -halfW - upturn,
    eaveY - 1,
    -halfW + 5,
    eaveY - 6,
    -halfW * 0.52,
    ridgeY + 6,
    -halfW * 0.18,
    ridgeY,
    0,
    ridgeY - 1.4,
    halfW * 0.18,
    ridgeY,
    halfW * 0.52,
    ridgeY + 6,
    halfW - 5,
    eaveY - 6,
    halfW + upturn,
    eaveY - 1,
    halfW * 0.76,
    eaveY + 7,
    0,
    eaveY + 10,
    -halfW * 0.76,
    eaveY + 7,
  ];
  fillPoly(ctx, pts, linearGrad(ctx, -halfW, ridgeY, halfW, eaveY + 10, [
    [0, p.roofHi],
    [0.45, p.roofMid],
    [1, p.roofLo],
  ]));
  ctx.save();
  polygon(ctx, pts);
  ctx.clip();
  // shingle ribs fanning from the ridge
  ctx.strokeStyle = alpha(p.roofLo, 0.62);
  ctx.lineWidth = 1;
  for (let i = -5; i <= 5; i++) {
    const t = i / 5;
    ctx.beginPath();
    ctx.moveTo(t * halfW * 0.2, ridgeY + 2);
    ctx.quadraticCurveTo(t * halfW * 0.72, ridgeY + 12, t * halfW * 1.05 + (i < 0 ? -upturn * 0.3 : upturn * 0.3), eaveY + 6);
    ctx.stroke();
  }
  // scalloped tile arcs near the eave
  ctx.strokeStyle = alpha(p.roofHi, 0.3);
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 9; i++) {
    const xx = -halfW * 0.82 + (i / 8) * halfW * 1.64;
    ctx.beginPath();
    ctx.arc(xx, eaveY + 1, 5, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();
  }
  ctx.restore();
  // ridge highlight
  ctx.strokeStyle = alpha(p.roofHi, 0.8);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-halfW * 0.46, ridgeY + 5.4);
  ctx.quadraticCurveTo(0, ridgeY - 1.4, halfW * 0.46, ridgeY + 5.4);
  ctx.stroke();
  // gold trim along the eave
  ctx.strokeStyle = alpha(p.trim, 0.88);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-halfW - upturn + 1, eaveY - 0.4);
  ctx.quadraticCurveTo(-halfW * 0.76, eaveY + 8.6, 0, eaveY + 11.4);
  ctx.quadraticCurveTo(halfW * 0.76, eaveY + 8.6, halfW + upturn - 1, eaveY - 0.4);
  ctx.stroke();
  // snow load
  softBlob(ctx, -halfW * 0.42, ridgeY + 12, halfW * 0.52, 8.5, ST.snowHi, 0.94, -0.1);
  softBlob(ctx, halfW * 0.16, ridgeY + 10, halfW * 0.42, 7, ST.snowHi, 0.82, -0.06);
  softBlob(ctx, halfW * 0.68, eaveY + 0.5, halfW * 0.24, 5, ST.snowLight, 0.72);

  // upturned gold finials at both tips
  for (const s of [-1, 1]) {
    const tx = s * (halfW + upturn + 1);
    const ty = eaveY - 3;
    fillEllipse(ctx, tx, ty, 3.4, 3.4, '#6b4a1c');
    fillEllipse(ctx, tx - 0.5, ty - 0.6, 2.5, 2.5, p.trim);
    fillEllipse(ctx, tx - 0.9, ty - 1.1, 1.1, 1.1, '#fffbe6');
    sparkle(ctx, tx, ty, 7, 0, 0.22);
    ctx.fillStyle = alpha(p.trim, 0.85);
    ctx.fill();
  }
}

function softEaveShadow(ctx: CanvasRenderingContext2D, halfW: number, eaveY: number): void {
  ctx.save();
  ctx.globalAlpha = 0.6;
  fillEllipse(ctx, 0, eaveY + 8, halfW * 0.9, 9, 'rgba(2,5,10,0.55)');
  ctx.restore();
}

function eagle(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, a = '#f4c978', b = '#9b6c2c'): void {
  bakedGlow(ctx, x, y, 20 * s, a, 0.35);
  // tail
  fillPoly(ctx, [x - 2.6 * s, y + 3 * s, x + 2.6 * s, y + 3 * s, x + 1.4 * s, y + 9 * s, x, y + 7.6 * s, x - 1.4 * s, y + 9 * s], b);
  // spread wings
  fillPoly(
    ctx,
    [x - 1.6 * s, y - 2 * s, x - 8 * s, y - 8 * s, x - 16 * s, y - 10 * s, x - 13 * s, y - 5 * s, x - 8 * s, y - 2 * s, x - 5 * s, y + 2.6 * s, x - 1.8 * s, y + 2 * s],
    a,
  );
  fillPoly(
    ctx,
    [x + 1.6 * s, y - 2 * s, x + 8 * s, y - 8 * s, x + 16 * s, y - 10 * s, x + 13 * s, y - 5 * s, x + 8 * s, y - 2 * s, x + 5 * s, y + 2.6 * s, x + 1.8 * s, y + 2 * s],
    a,
  );
  // feather strokes
  ctx.strokeStyle = alpha(b, 0.8);
  ctx.lineWidth = 0.9 * s;
  for (const d of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + d * 4 * s, y - 3.4 * s);
    ctx.lineTo(x + d * 11.4 * s, y - 7.6 * s);
    ctx.moveTo(x + d * 3.6 * s, y - 1.2 * s);
    ctx.lineTo(x + d * 9.6 * s, y - 3.8 * s);
    ctx.stroke();
  }
  // body + head
  fillEllipse(ctx, x, y, 3 * s, 4.6 * s, a);
  fillEllipse(ctx, x, y - 5.4 * s, 2.6 * s, 2.8 * s, '#fff3cf');
  fillPoly(ctx, [x + 1.4 * s, y - 6 * s, x + 5.4 * s, y - 5 * s, x + 1.6 * s, y - 3.8 * s], b);
  fillEllipse(ctx, x + 0.7 * s, y - 5.8 * s, 0.62 * s, 0.62 * s, '#241a10');
  // chest highlight
  fillEllipse(ctx, x - 0.8 * s, y - 0.6 * s, 1.2 * s, 2.2 * s, '#fff1c9');
}

function crescent(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, colHi: string, glow: boolean): void {
  const draw = (): void => {
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI * 0.42, Math.PI * 1.58, false);
    ctx.arc(x + r * 0.5, y, r * 0.82, Math.PI * 1.42, Math.PI * 0.58, true);
    ctx.closePath();
  };
  if (glow) bakedGlow(ctx, x, y, r * 3.2, col, 0.55);
  draw();
  ctx.fillStyle = linearGrad(ctx, x - r, y - r, x + r * 0.4, y + r, [
    [0, colHi],
    [0.5, col],
    [1, alpha(col, 0.75)],
  ]);
  ctx.fill();
  ctx.strokeStyle = alpha('#ffffff', 0.75);
  ctx.lineWidth = 1;
  ctx.stroke();
}

/* ------------------------------------------------------------------ */
/* Base                                                                */
/* ------------------------------------------------------------------ */

function drawBase(ctx: CanvasRenderingContext2D, tier: TierKey): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  const p = palFor(tier);

  softBlob(ctx, 5, 13, 50, 26, '#02050c', 0.68);

  if (A || B) {
    // Moonstalker / Windrunner: the Eagle Watch tower, re-dressed for its mastery.
    // plinth + stone drum
    plinth(ctx, 34, 17, 9, { inlay: p.trim, snow: 1 });
    stoneDrum(ctx, 4, -19, 25, { inlay: p.trim, courses: 3 });
    // door arch in the drum
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-7, 4);
    ctx.lineTo(-7, -8);
    ctx.quadraticCurveTo(-7, -15, 0, -15);
    ctx.quadraticCurveTo(7, -15, 7, -8);
    ctx.lineTo(7, 4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(5,8,14,0.85)';
    ctx.fill();
    ctx.strokeStyle = alpha(p.trim, 0.8);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    // wooden gallery
    timberPost(ctx, -20, -38, -14, 5.5);
    timberPost(ctx, 20, -38, -14, 5.5);
    timberBeam(ctx, -22, -32, 22, -22, 3.4);
    timberBeam(ctx, 22, -32, -22, -22, 3.4);
    fillEllipse(ctx, 0, -39.5, 31, 13, '#1c130e');
    fillEllipse(ctx, 0, -38.6, 31, 13, '#4c3422');
    fillEllipse(ctx, 0, -42, 30.5, 12.5, linearGrad(ctx, -26, -54, 26, -30, [
      [0, '#a17a53'],
      [0.45, '#6b4c34'],
      [1, '#33241a'],
    ]));
    // planks
    ctx.strokeStyle = 'rgba(26,17,11,0.55)';
    ctx.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(-27, -42 + i * 4.2);
      ctx.quadraticCurveTo(0, -42 + i * 4.2 + 5.5, 27, -42 + i * 4.2);
      ctx.stroke();
    }
    // railing
    for (const rx of [-29, -18, -6, 6, 18, 29]) {
      timberPost(ctx, rx, -52 + Math.abs(rx) * 0.13, -38 + Math.abs(rx) * 0.06, 3.2);
    }
    timberBeam(ctx, -31, -51, 31, -51, 2.5);
    // snow on the rail
    for (const sx of [-25, -11, 7, 22]) softBlob(ctx, sx, -52.5, 6, 2.4, ST.snowHi, 0.85);
    // ladder
    timberBeam(ctx, 15, -30, 24, 4, 2.6);
    timberBeam(ctx, 21, -31, 30, 3, 2.6);
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.6) / 5.6;
      timberBeam(ctx, 15 + 9 * t, -30 + 34 * t, 21 + 9 * t, -31 + 34 * t, 2, '#8b6a4a', '#3a2a1f');
    }
    // banners hanging from gallery
    cloth(ctx, [-17, -31, -6, -31, -6, -13, -10, -9, -12, -13, -17, -10], p.bannerA, p.bannerB, p.trim);
    leafSigil(ctx, -11.5, -22, 3.4, p.trim);
    if (!A) {
      cloth(ctx, [7, -31, 18, -31, 18, -12, 14, -8, 12, -12, 7, -9], p.bannerA, p.bannerB, p.trim);
      leafSigil(ctx, 12.5, -21, 3.4, p.trim);
    } else {
      // crescent banner
      cloth(ctx, [8, -31, 19, -31, 19, -11, 15, -7, 13, -12, 8, -9], p.bannerA, p.bannerB, p.trim);
      crescent(ctx, 13.6, -21, 4.2, '#d8f5ff', '#ffffff', false);
    }
    // mantle roof
    canopy(ctx, 30, -88, -70, p, 7);
    // gold ornament: eagle (B) / crescent moon (A) at the ridge
    if (A) {
      // tall crescent standard
      timberPost(ctx, 0, -108, -86, 2.6, '#9fb3cf', '#5c6d8c', '#2b3752');
      crescent(ctx, 0, -106, 10.5, '#d6f6ff', '#ffffff', true);
      softBlob(ctx, 0, -106, 22, 22, '#8fdcff', 0.34);
      sparkle(ctx, 8, -111, 4.4, 0.2, 0.22);
      ctx.fillStyle = 'rgba(232,251,255,0.9)';
      ctx.fill();
      sparkle(ctx, -9, -101, 3.2, 0.6, 0.24);
      ctx.fill();
      // wolf pelt draped on the front rail
      fillPoly(
        ctx,
        [-29, -43, -19, -44, -13, -41, -16, -35, -12, -31, -18, -29, -22, -34, -27, -31, -30, -37],
        linearGrad(ctx, -30, -44, -14, -30, [
          [0, '#e9f1fb'],
          [0.55, '#a9bcd4'],
          [1, '#5a6c86'],
        ]),
      );
      ctx.strokeStyle = 'rgba(60,80,110,0.6)';
      ctx.lineWidth = 0.9;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-28 + i * 3.6, -41);
        ctx.lineTo(-25 + i * 3.2, -33 - (i % 2) * 2);
        ctx.stroke();
      }
    } else {
      eagle(ctx, 0, -94, 1.25, '#ffe2a6', '#b98538');
      // triple wind pennants streaming right from tall masts
      timberPost(ctx, -24, -100, -72, 2.4, '#b58a58', '#7b5a3a', '#3a2a1c');
      timberPost(ctx, 25, -104, -72, 2.4, '#b58a58', '#7b5a3a', '#3a2a1c');
      pennant(ctx, -24, -100, 26, 9, p.bannerA, p.bannerB, p.trim);
      pennant(ctx, 27, -104, 30, 10, p.bannerA, p.bannerB, p.trim);
      pennant(ctx, 29, -92, 22, 8, '#e6c477', '#a37d3c', '#fff3d4');
      // wind swirls
      ctx.strokeStyle = 'rgba(190,255,205,0.4)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(36 + i * 4, -40 - i * 9, 10 - i * 1.6, -0.7, 1.4);
        ctx.stroke();
      }
      // green scarf / ribbons
      cloth(ctx, [2, -60, 14, -58, 24, -54, 18, -50, 26, -46, 12, -48, 2, -52], '#5bb87e', '#266b48', '#ffe3ac');
    }
    // braziers on the plinth
    for (const s of [-1, 1]) {
      const bx = s * 36;
      const by = 8;
      fillEllipse(ctx, bx + 2, by + 3, 9, 5, 'rgba(2,4,8,0.6)');
      fillEllipse(ctx, bx, by + 2, 8, 4.4, ST.snowLight);
      ctx.fillStyle = ST.dark;
      ctx.beginPath();
      rr(ctx, bx - 4.5, by - 5, 9, 8, 2);
      ctx.fill();
      ctx.fillStyle = ST.mid;
      ctx.beginPath();
      rr(ctx, bx - 4.5, by - 6, 9, 3.4, 2);
      ctx.fill();
      fillPoly(ctx, [bx - 7, by - 12, bx + 7, by - 12, bx + 5, by - 6, bx - 5, by - 6], '#2a2622');
      fillPoly(ctx, [bx - 7, by - 12, bx + 7, by - 12, bx + 6, by - 10, bx - 6, by - 10], '#75685a');
      fillEllipse(ctx, bx, by - 11.8, 5, 2, '#ffb45e');
      bakedGlow(ctx, bx, by - 13, 17, '#ffb066', 0.55);
    }
    softBlob(ctx, 2, 16, 44, 12, '#02050c', 0.35);
    return;
  }

  if (lvl >= 3) {
    // Eagle Watch (tier 3)
    plinth(ctx, 33, 16.5, 9, { inlay: p.trim, snow: 1 });
    stoneDrum(ctx, 4, -20, 24, { inlay: p.trim, courses: 3 });
    // arched doorway
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-6.5, 5);
    ctx.lineTo(-6.5, -7);
    ctx.quadraticCurveTo(-6.5, -14, 0, -14);
    ctx.quadraticCurveTo(6.5, -14, 6.5, -7);
    ctx.lineTo(6.5, 5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(5,8,14,0.86)';
    ctx.fill();
    ctx.strokeStyle = alpha(p.trim, 0.8);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    // timber gallery
    timberPost(ctx, -20, -40, -15, 5.4);
    timberPost(ctx, 20, -40, -15, 5.4);
    timberBeam(ctx, -22, -34, 22, -24, 3.2);
    timberBeam(ctx, 22, -34, -22, -24, 3.2);
    fillEllipse(ctx, 0, -40.5, 31, 12.5, '#1c130e');
    fillEllipse(ctx, 0, -39.6, 30.6, 12.4, '#4c3422');
    fillEllipse(ctx, 0, -43, 30.5, 12.4, linearGrad(ctx, -26, -55, 26, -31, [
      [0, '#a17a53'],
      [0.45, '#6b4c34'],
      [1, '#33241a'],
    ]));
    ctx.strokeStyle = 'rgba(26,17,11,0.55)';
    ctx.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(-27, -43 + i * 4.2);
      ctx.quadraticCurveTo(0, -43 + i * 4.2 + 5.5, 27, -43 + i * 4.2);
      ctx.stroke();
    }
    // railing
    for (const rx of [-29, -18, -6, 6, 18, 29]) timberPost(ctx, rx, -53 + Math.abs(rx) * 0.13, -39 + Math.abs(rx) * 0.06, 3.2);
    timberBeam(ctx, -31, -52, 31, -52, 2.5);
    for (const sx of [-25, -11, 7, 22]) softBlob(ctx, sx, -53.5, 6, 2.4, ST.snowHi, 0.85);
    // ladder
    timberBeam(ctx, 15, -31, 24, 4, 2.6);
    timberBeam(ctx, 21, -32, 30, 3, 2.6);
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.6) / 5.6;
      timberBeam(ctx, 15 + 9 * t, -31 + 35 * t, 21 + 9 * t, -32 + 35 * t, 2, '#8b6a4a', '#3a2a1f');
    }
    // long banners
    cloth(ctx, [-19, -32, -7, -32, -7, -11, -10, -6, -13, -11, -19, -8], p.bannerA, p.bannerB, p.trim);
    leafSigil(ctx, -13, -22, 3.8, p.trim);
    cloth(ctx, [7, -32, 19, -32, 19, -11, 15, -6, 13, -11, 7, -8], p.bannerA, p.bannerB, p.trim);
    leafSigil(ctx, 13, -22, 3.8, p.trim);
    if ((tier as string) !== '4a' && (tier as string) !== '4b') {
      // horn
      ctx.save();
      ctx.translate(27, -34);
      ctx.rotate(0.5);
      ctx.strokeStyle = '#d9c49a';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0.2, 2.6);
      ctx.stroke();
      ctx.strokeStyle = '#8c6f42';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0.4, 2.2);
      ctx.stroke();
      ctx.restore();
    }
    // great canopy
    canopy(ctx, 31, -88, -70, p, 7);
    // eagle standard on the ridge
    eagle(ctx, 0, -94, 1.25, '#ffe2a6', '#b98538');
    // small gold finial pennants on the canopy corners
    pennant(ctx, 33, -80, 15, 6, p.bannerA, p.bannerB, p.trim);
    // mast with long pennant on the right
    timberPost(ctx, 34, -104, -76, 2.6, '#b58a58', '#7b5a3a', '#3a2a1c');
    pennant(ctx, 35, -102, 22, 8, p.bannerA, p.bannerB, p.trim);
    // braziers
    for (const s of [-1, 1]) {
      const bx = s * 36;
      const by = 8;
      fillEllipse(ctx, bx + 2, by + 3, 9, 5, 'rgba(2,4,8,0.6)');
      fillEllipse(ctx, bx, by + 2, 8, 4.4, ST.snowLight);
      ctx.fillStyle = ST.dark;
      ctx.beginPath();
      rr(ctx, bx - 4.5, by - 5, 9, 8, 2);
      ctx.fill();
      ctx.fillStyle = ST.mid;
      ctx.beginPath();
      rr(ctx, bx - 4.5, by - 6, 9, 3.4, 2);
      ctx.fill();
      fillPoly(ctx, [bx - 7, by - 12, bx + 7, by - 12, bx + 5, by - 6, bx - 5, by - 6], '#2a2622');
      ctx.fillStyle = '#75685a';
      fillPoly(ctx, [bx - 7, by - 12, bx + 7, by - 12, bx + 6, by - 10, bx - 6, by - 10], '#75685a');
      fillEllipse(ctx, bx, by - 11.8, 5, 2, '#ffb45e');
      bakedGlow(ctx, bx, by - 13, 17, '#ffb066', 0.55);
    }
    softBlob(ctx, 2, 16, 44, 12, '#02050c', 0.35);
    return;
  }

  if (lvl === 2) {
    // Sharpshooter's Perch
    plinth(ctx, 32, 16, 8, { snow: 1 });
    stoneDrum(ctx, 2, -10, 23, { courses: 2 });
    // tall posts
    for (const px of [-18, 18]) {
      timberPost(ctx, px, -46, -8, 5.4);
      // cross brace
      timberBeam(ctx, px, -14, -px * 0.25, -32, 2.8);
    }
    timberBeam(ctx, -20, -18, 20, -18, 3);
    // platform
    fillEllipse(ctx, 0, -43.5, 28, 11.5, '#1c130e');
    fillEllipse(ctx, 0, -42.6, 27.6, 11.2, '#4c3422');
    fillEllipse(ctx, 0, -45.8, 27.4, 11, linearGrad(ctx, -24, -56, 24, -35, [
      [0, '#a17a53'],
      [0.45, '#6b4c34'],
      [1, '#33241a'],
    ]));
    ctx.strokeStyle = 'rgba(26,17,11,0.55)';
    ctx.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(-24, -45.8 + i * 3.8);
      ctx.quadraticCurveTo(0, -45.8 + i * 3.8 + 5, 24, -45.8 + i * 3.8);
      ctx.stroke();
    }
    // railing
    for (const rx of [-26, -15, -4, 7, 18, 26]) timberPost(ctx, rx, -55 + Math.abs(rx) * 0.12, -42 + Math.abs(rx) * 0.07, 3);
    timberBeam(ctx, -27, -54.4, 27, -54.4, 2.3);
    for (const sx of [-21, -8, 9, 21]) softBlob(ctx, sx, -55.6, 5.4, 2.2, ST.snowHi, 0.86);
    // canopy posts (behind roof)
    timberPost(ctx, -22, -74, -48, 3.2);
    timberPost(ctx, 22, -74, -48, 3.2);
    // canopy
    canopy(ctx, 27, -86, -70, p, 5);
    // small pennant from the ridge
    timberPost(ctx, 0, -95, -86, 2.2, '#b58a58', '#7b5a3a', '#3a2a1c');
    pennant(ctx, 1, -94, 20, 7, p.bannerA, p.bannerB, p.trim);
    // front banner
    cloth(ctx, [-11, -36, 1, -36, 1, -16, -2, -11, -5, -16, -11, -13], p.bannerA, p.bannerB, p.trim);
    leafSigil(ctx, -5, -26, 3.4, p.trim);
    // ladder
    timberBeam(ctx, 13, -33, 23, 4, 2.6);
    timberBeam(ctx, 19, -34, 29, 3, 2.6);
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.6) / 5.6;
      timberBeam(ctx, 13 + 10 * t, -33 + 37 * t, 19 + 10 * t, -34 + 37 * t, 2, '#8b6a4a', '#3a2a1f');
    }
    // arrow crate at the right foot
    ctx.save();
    ctx.translate(22, 2);
    fillEllipse(ctx, 2, 4, 11, 5.4, 'rgba(2,4,8,0.6)');
    ctx.fillStyle = '#3c2a1f';
    ctx.beginPath();
    rr(ctx, -8, -8, 16, 13, 2.5);
    ctx.fill();
    ctx.fillStyle = linearGrad(ctx, -8, -8, 8, 5, [
      [0, '#9a7250'],
      [0.5, '#6b4a34'],
      [1, '#3a2a1e'],
    ]);
    ctx.beginPath();
    rr(ctx, -7, -8, 14, 11, 2);
    ctx.fill();
    ctx.fillStyle = '#4a4f58';
    ctx.beginPath();
    rr(ctx, -8, -5, 16, 2.4, 1);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = '#d8c39e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-4 + i * 4, -8);
      ctx.lineTo(-5 + i * 4, -17);
      ctx.stroke();
      fillPoly(ctx, [-7.5 + i * 4, -17, -2.5 + i * 4, -17, -5 + i * 4, -21], '#6fa77e');
    }
    ctx.restore();
    // lantern left
    timberBeam(ctx, -27, -47, -32, -47, 2.4);
    lantern(ctx, -32, -42, 1);
    softBlob(ctx, 2, 14, 42, 9, '#02050c', 0.4);
    return;
  }

  // ---- Tier 1: Ranger's Roost --------------------------------------
  plinth(ctx, 29, 14.5, 7, { snow: 1 });
  // four posts
  timberPost(ctx, -16, -36, 4, 4.8);
  timberPost(ctx, 16, -36, 4, 4.8);
  timberBeam(ctx, -16, -12, 16, -24, 2.4);
  timberBeam(ctx, 16, -12, -16, -24, 2.4);
  // platform
  fillEllipse(ctx, 0, -33.4, 26, 11.4, '#1c130e');
  fillEllipse(ctx, 0, -32.4, 25.6, 11, '#4c3422');
  fillEllipse(ctx, 0, -35.6, 25.6, 11, linearGrad(ctx, -22, -46, 22, -24, [
    [0, '#a17a53'],
    [0.45, '#6b4c34'],
    [1, '#33241a'],
  ]));
  ctx.strokeStyle = 'rgba(26,17,11,0.55)';
  ctx.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(-23, -35.6 + i * 3.8);
    ctx.quadraticCurveTo(0, -35.6 + i * 3.8 + 5, 23, -35.6 + i * 3.8);
    ctx.stroke();
  }
  // railing
  for (const rx of [-24, -13, -2, 9, 20]) timberPost(ctx, rx, -45 + Math.abs(rx) * 0.12, -32 + Math.abs(rx) * 0.07, 2.8);
  timberBeam(ctx, -25, -44.4, 23, -44.4, 2.2);
  for (const sx of [-19, -7, 8, 19]) softBlob(ctx, sx, -45.4, 5, 2, ST.snowHi, 0.86);
  // front banner
  cloth(ctx, [-7, -27, 4, -27, 4, -11, 1, -7, -2, -11, -7, -9], p.bannerA, p.bannerB, p.trim);
  leafSigil(ctx, -1.5, -19, 3, p.trim);
  // ladder
  timberBeam(ctx, 13, -26, 22, 4, 2.4);
  timberBeam(ctx, 18, -27, 27, 3, 2.4);
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.7) / 4.6;
    timberBeam(ctx, 13 + 9 * t, -26 + 30 * t, 18 + 9 * t, -27 + 30 * t, 1.9, '#8b6a4a', '#3a2a1f');
  }
  // quiver / arrow bundle leaning at the right
  ctx.save();
  ctx.translate(-22, -2);
  ctx.rotate(-0.3);
  fillEllipse(ctx, 1, 9, 6, 3, 'rgba(2,4,8,0.55)');
  ctx.fillStyle = '#4d3929';
  ctx.beginPath();
  rr(ctx, -3.5, -6, 7, 17, 2.4);
  ctx.fill();
  ctx.fillStyle = '#8a6a4a';
  ctx.beginPath();
  rr(ctx, -2.6, -6, 2.2, 17, 1);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = '#d8c39e';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-2 + i * 2, -6);
    ctx.lineTo(-3 + i * 2, -15);
    ctx.stroke();
    fillPoly(ctx, [-4.6 + i * 2, -15, -0.6 + i * 2, -15, -2.6 + i * 2, -19], '#6fa77e');
  }
  ctx.restore();
  // lantern on the left
  timberBeam(ctx, -25, -36, -32, -36, 2.2);
  lantern(ctx, -32, -31, 0.95);
  softBlob(ctx, 2, 14, 40, 9, '#02050c', 0.4);
}

/* ------------------------------------------------------------------ */
/* Head — the archer                                                   */
/* ------------------------------------------------------------------ */

function drawArcher(ctx: CanvasRenderingContext2D, tier: TierKey): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  const p = palFor(tier);
  const s = lvl === 1 ? 0.96 : lvl === 2 ? 1.04 : 1.14;
  ctx.save();
  ctx.scale(s, s);

  // back cloak / cape
  fillPoly(
    ctx,
    [-3, -3, -9, -1, -16, 4, -18, 10, -12, 9, -8, 11, -2, 9, 2, 4],
    linearGrad(ctx, -18, 0, 0, 10, [
      [0, p.cloakHi],
      [0.45, p.cloakMid],
      [1, p.cloakLo],
    ]),
  );
  ctx.strokeStyle = alpha(p.cloakLo, 0.7);
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // quiver behind the right shoulder
  ctx.save();
  ctx.translate(-7, 1);
  ctx.rotate(0.35);
  ctx.fillStyle = '#4d3929';
  ctx.beginPath();
  rr(ctx, -3, -7, 6, 13, 2);
  ctx.fill();
  ctx.fillStyle = '#8a6a4a';
  ctx.beginPath();
  rr(ctx, -2.4, -7, 1.8, 13, 1);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = '#e2d1ad';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-1.5 + i * 1.6, -7);
    ctx.lineTo(-2.5 + i * 1.8, -14);
    ctx.stroke();
    fillPoly(ctx, [-4 + i * 1.8, -14, -0.4 + i * 1.8, -14, -2.2 + i * 1.8, -17.6], A ? '#cfefff' : '#74b48a');
  }
  ctx.restore();

  // torso cloak
  const body = [-7, -2.4, 6, -3.4, 9.4, 2.4, 10, 9.4, -10.5, 9.4, -9.4, 3.4];
  fillPoly(ctx, body, linearGrad(ctx, -9, -3, 8, 10, [
    [0, p.cloakHi],
    [0.45, p.cloakMid],
    [1, p.cloakLo],
  ]));
  ctx.strokeStyle = alpha(p.cloakLo, 0.8);
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // belt & trim
  ctx.strokeStyle = p.trim;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-8.4, 5);
  ctx.quadraticCurveTo(0, 6.8, 8.8, 5);
  ctx.stroke();
  ctx.fillStyle = '#ffe6ad';
  ctx.beginPath();
  ctx.arc(1.6, 6, 1.4, 0, TAU);
  ctx.fill();
  // hem notch
  ctx.strokeStyle = alpha(p.cloakLo, 0.75);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-3, 5.6);
  ctx.lineTo(-4.4, 9.4);
  ctx.moveTo(4, 5.6);
  ctx.lineTo(5, 9.4);
  ctx.stroke();

  // shoulder pauldron
  fillEllipse(ctx, -4.8, -1.6, 4.2, 3.6, A ? '#9fb7d8' : lvl >= 2 ? '#8a7a4e' : '#5e6f5a', 0.2);
  fillEllipse(ctx, -5.4, -2.6, 2.6, 1.8, A ? '#e3f4ff' : '#ffe9b4', 0.2);
  if (lvl >= 3) {
    // gold shoulder guard on the bow arm
    fillEllipse(ctx, 5.2, -1.8, 3.8, 3.2, '#d8ab5e', 0.2);
    fillEllipse(ctx, 4.8, -2.6, 2.2, 1.5, '#fff2c8', 0.2);
  }
  if (A) {
    // silver wolf-pelt mantle
    fillPoly(
      ctx,
      [-9, -3.4, -3, -6, 4, -5, 8, -2.6, 5, -1.6, 1, -3.4, -3, -1.4, -7, -0.6],
      linearGrad(ctx, -9, -6, 7, 0, [
        [0, '#f2f8ff'],
        [0.55, '#b1c2da'],
        [1, '#697c99'],
      ]),
    );
    fillEllipse(ctx, -8.4, -1.4, 2.2, 2.6, '#dbe8f8');
  }

  // head: hood & shadowed face
  // hood back
  fillEllipse(ctx, -0.8, -10, 8.6, 9.2, p.cloakMid);
  // hood outer
  fillPoly(ctx, [-8, -7, -7.6, -14.6, -4, -18.2, 0, -19, 3.4, -16.8, 5.2, -12.6, 5, -7.6, 0, -5.6, -4.6, -5.8], linearGrad(ctx, -8, -19, 4, -5, [
    [0, p.cloakHi],
    [0.5, p.cloakMid],
    [1, p.cloakLo],
  ]));
  ctx.strokeStyle = alpha(p.cloakLo, 0.85);
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // face void
  fillEllipse(ctx, 0.8, -10.6, 4.4, 5, 'rgba(12,18,24,0.92)');
  // glowing eyes
  fillEllipse(ctx, 0.2, -11.1, 1.05, 0.82, A ? '#c6f4ff' : '#a8ffd0');
  fillEllipse(ctx, 3.1, -11.1, 1.05, 0.82, A ? '#c6f4ff' : '#a8ffd0');
  softBlob(ctx, 1.6, -11, 6, 3.2, A ? '#9fe8ff' : '#8ee6a8', 0.32);
  // hood rim highlight
  ctx.strokeStyle = alpha(p.trim, 0.86);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-7, -9.6);
  ctx.quadraticCurveTo(-7.2, -16.4, -1.4, -18.2);
  ctx.stroke();
  // hood point & feather
  fillPoly(ctx, [-4, -17.6, -9, -20.6, -7.2, -15.4], p.cloakMid);
  if (B) {
    // long wind-blown feather
    fillPoly(ctx, [-7, -17, -16, -21.4, -18.6, -19.4, -9, -14.6], '#e8d59a');
    ctx.strokeStyle = '#b08c48';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-8, -16);
    ctx.lineTo(-17, -20.4);
    ctx.stroke();
  } else {
    fillPoly(ctx, [-6.4, -17.6, -12.4, -21.4, -13, -19, -7.6, -15], A ? '#dff6ff' : '#f4e4b8');
  }
  if (A) {
    // tiny crescent mark on the brow
    crescent(ctx, -0.6, -16.6, 2.3, '#dff7ff', '#ffffff', false);
  }
  if (lvl >= 3) {
    // golden circlet
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-5.4, -15.4);
    ctx.quadraticCurveTo(0, -17, 5.6, -14.4);
    ctx.stroke();
  }

  // ---- Bow(s) & arrow ------------------------------------------------
  const drawBow = (ox: number, oy: number, scale: number, col: string, glow: boolean, arrowY: number, nocked: boolean): void => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    // limbs
    if (glow) bakedGlow(ctx, 8, 0, 24, p.bowGlow, 0.5);
    ctx.strokeStyle = '#2a2119';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(8, -15);
    ctx.quadraticCurveTo(22, -8, 21.4, 0);
    ctx.quadraticCurveTo(22, 8, 8, 15);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(8, -15);
    ctx.quadraticCurveTo(22, -8, 21.4, 0);
    ctx.quadraticCurveTo(22, 8, 8, 15);
    ctx.stroke();
    if (glow) {
      ctx.strokeStyle = 'rgba(232,252,255,0.9)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(12, -11.6);
      ctx.quadraticCurveTo(21, -6, 20.6, 0);
      ctx.stroke();
    }
    // grip
    fillEllipse(ctx, 21.2, 0, 2, 3.2, '#5a4326');
    fillEllipse(ctx, 20.9, -0.6, 1.1, 1.6, '#e4bc76');
    // tips
    fillEllipse(ctx, 8, -15, 1.8, 1.8, p.trim);
    fillEllipse(ctx, 8, 15, 1.8, 1.8, p.trim);
    // string
    ctx.strokeStyle = 'rgba(244,240,224,0.82)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(8, -15);
    ctx.quadraticCurveTo(9.6, 0, 8, 15);
    ctx.stroke();
    if (nocked) {
      // arrow shaft & head
      ctx.strokeStyle = '#e2cda4';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(0, arrowY);
      ctx.lineTo(29, arrowY);
      ctx.stroke();
      fillPoly(ctx, [27, arrowY - 2.6, 33, arrowY, 27, arrowY + 2.6], '#d9e6f0');
      fillPoly(ctx, [29.6, arrowY - 1.2, 32, arrowY, 29.6, arrowY + 1.2], '#ffffff');
      fillPoly(ctx, [0.6, arrowY - 2.6, 4.6, arrowY, 0.6, arrowY + 2.6], A ? '#9fe8ff' : B ? '#8ee6a8' : '#7fbf8c');
    }
    ctx.restore();
  };

  // drawing arm (behind bow)
  ctx.strokeStyle = p.cloakMid;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, 0.4);
  ctx.quadraticCurveTo(11, -1.6, 15.6, 0.4);
  ctx.stroke();
  ctx.strokeStyle = p.cloakHi;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(5, -0.6);
  ctx.quadraticCurveTo(10.6, -2.4, 14.6, -0.4);
  ctx.stroke();

  if (B) {
    // Windrunner: twin bows + fan of three arrows
    drawBow(-1.4, 3.2, 0.88, p.bow, false, 3.2, true);
    drawBow(1.2, -3.6, 0.9, '#d8f2c0', true, -3.6, true);
    drawBow(0, 0, 1.02, p.bow, false, 0, true);
    // fletch ribbons at the back
    fillPoly(ctx, [-9, -5, -15, -7.6, -13.4, -4, -16, -2.4, -9, -1.6], '#6fc98c');
    fillPoly(ctx, [-8, 8, -14, 9.4, -12, 11.6, -15, 13.4, -7, 11.4], '#6fc98c');
    // wind swirl
    ctx.strokeStyle = 'rgba(190,255,208,0.7)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(31, -10, 5, -0.8, 1.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(35, 11, 4, 1.9, 4.2);
    ctx.stroke();
  } else if (A) {
    // Moonstalker: long moonlit bow with a crescent counterweight
    drawBow(0, 0, 1.14, p.bow, true, 0, true);
    // arrow glow
    ctx.strokeStyle = 'rgba(200,245,255,0.75)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(15, -1.4);
    ctx.lineTo(30, -1.4);
    ctx.stroke();
    // floating moon shard by the bow
    crescent(ctx, 25, -13, 4.6, '#cdf4ff', '#ffffff', true);
    // silver fletching
    fillPoly(ctx, [-0.4, -2.6, 4.4, 0, -0.4, 2.6], '#d8f4ff');
  } else {
    drawBow(0, 0, lvl >= 3 ? 1.1 : lvl === 2 ? 1.04 : 0.96, p.bow, false, 0, true);
    // fletching colour by tier
    fillPoly(ctx, [-0.4, -2.4, 4.2, 0, -0.4, 2.4], lvl >= 2 ? '#8ee6a8' : '#7fbf8c');
  }

  // bow hand over the grip
  fillEllipse(ctx, 15.6, 0.6, 2.5, 2.8, '#2f4d3c');
  fillEllipse(ctx, 15.2, 0.2, 1.4, 1.5, '#d9b48d');

  ctx.restore();
}

export const rangerArt: FamilyArt = {
  pivot: {
    1: { x: 0, y: -45 },
    2: { x: 0, y: -53 },
    3: { x: 0, y: -56 },
    '4a': { x: 0, y: -56 },
    '4b': { x: 0, y: -56 },
  },
  headMode: 'aim',
  drawBase,
  drawHead: drawArcher,
};
