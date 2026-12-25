/**
 * Ember Mortar — dwarven iron bombards on snow-dusted gun platforms.
 * Mastery A (Dragonfire): bronze dragon-maw siege mortar with furnace belly & wings.
 * Mastery B (Siegebreaker): dark blue-steel heavy siege gun with gold rune bands, spikes & winch.
 */
import type { FamilyArt } from './types';
import {
  ST,
  softBlob,
  plinth,
  cloth,
  bakedGlow,
  brightDot,
  runeGlyph,
  alpha,
  fillEllipse,
  fillPoly,
  linearGrad,
  radialGrad,
  polygon,
  rr,
  sparkle,
  TAU,
  levelOf,
  type TierKey,
} from './prims';

interface GunPal {
  stoneHi: string;
  stoneMid: string;
  stoneDark: string;
  ironHi: string;
  ironMid: string;
  ironDark: string;
  ironDeep: string;
  band: string;
  bandHi: string;
  bandDark: string;
  glow: string;
  glowHot: string;
  clothA: string;
  clothB: string;
}

function gunPal(tier: TierKey): GunPal {
  if (tier === '4a') {
    return {
      stoneHi: '#a98b7c',
      stoneMid: '#634c46',
      stoneDark: '#2b1f21',
      ironHi: '#f0a36a',
      ironMid: '#a14f2c',
      ironDark: '#5a2617',
      ironDeep: '#230c08',
      band: '#ffcf7a',
      bandHi: '#fff1c8',
      bandDark: '#9b5c22',
      glow: '#ff9a52',
      glowHot: '#fff1b8',
      clothA: '#b33c28',
      clothB: '#4e160f',
    };
  }
  if (tier === '4b') {
    return {
      stoneHi: '#a9bdd4',
      stoneMid: '#5a6f8b',
      stoneDark: '#22304a',
      ironHi: '#b3c8e2',
      ironMid: '#506b8e',
      ironDark: '#22344f',
      ironDeep: '#0d1729',
      band: '#f2c978',
      bandHi: '#fff0c2',
      bandDark: '#8f6427',
      glow: '#ffd07a',
      glowHot: '#fff6d4',
      clothA: '#35568a',
      clothB: '#152a48',
    };
  }
  const lvl = levelOf(tier);
  return {
    stoneHi: '#b6c5d4',
    stoneMid: '#697b8e',
    stoneDark: '#2b3a4c',
    ironHi: lvl >= 3 ? '#a9b5c4' : '#99a4b4',
    ironMid: lvl >= 2 ? '#5c6778' : '#566070',
    ironDark: '#272e3a',
    ironDeep: '#11151c',
    band: lvl >= 2 ? '#d9a85c' : '#b8905a',
    bandHi: lvl >= 2 ? '#ffe4ae' : '#e6c68c',
    bandDark: '#7a5526',
    glow: '#ff9a62',
    glowHot: '#ffe0a6',
    clothA: '#b8522f',
    clothB: '#4a1a10',
  };
}

function octPoints(rx: number, ry: number, cy: number, rot = Math.PI / 8): number[] {
  const pts: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + rot;
    pts.push(Math.cos(a) * rx, cy + Math.sin(a) * ry);
  }
  return pts;
}

function cannonball(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  softBlob(ctx, x + 1.5, y + 2, r * 1.9, r * 1.1, '#02050c', 0.6);
  const g = ctx.createRadialGradient(x - r * 0.36, y - r * 0.42, r * 0.1, x, y, r * 1.05);
  g.addColorStop(0, '#aeb8c6');
  g.addColorStop(0.34, '#5a6472');
  g.addColorStop(0.78, '#252c36');
  g.addColorStop(1, '#0e1218');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(3,5,10,0.7)';
  ctx.lineWidth = 1;
  ctx.stroke();
  fillEllipse(ctx, x - r * 0.36, y - r * 0.42, r * 0.24, r * 0.17, 'rgba(255,255,255,0.62)', -0.5);
}

function shell(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, band: string, iron: string, tilt = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(s, s);
  // casing
  fillPoly(ctx, [-4, 0, -4, -9, 4, -9, 4, 0], linearGrad(ctx, -4, 0, 4, 0, [
    [0, '#e6c27e'],
    [0.45, '#b1803c'],
    [1, '#5c3d19'],
  ]));
  // pointed warhead
  fillPoly(ctx, [-4, -9, -3.2, -13, 0, -18, 3.2, -13, 4, -9], linearGrad(ctx, -4, -18, 4, -9, [
    [0, iron],
    [0.5, '#69717c'],
    [1, '#1b1f26'],
  ]));
  fillEllipse(ctx, -1.2, -12.2, 0.9, 2.6, 'rgba(255,255,255,0.5)', 0.2);
  ctx.strokeStyle = alpha(band, 0.9);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-4, -4.4);
  ctx.lineTo(4, -4.4);
  ctx.stroke();
  ctx.restore();
}

function drawBase(ctx: CanvasRenderingContext2D, tier: TierKey): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  const g = gunPal(tier);
  const pivotY = lvl === 1 ? -27 : lvl === 2 ? -30 : lvl === 3 ? -32 : A ? -34 : -35;

  softBlob(ctx, 4, 13, 52, 28, '#02050c', 0.72);

  // --- Octagonal gun platform -----------------------------------------
  fillPoly(ctx, octPoints(35, 21, 11), '#080d14');
  fillPoly(ctx, octPoints(34, 20, 9), g.stoneDark);
  fillPoly(ctx, octPoints(33, 19, 7), linearGrad(ctx, -30, -10, 30, 26, [
    [0, g.stoneHi],
    [0.42, g.stoneMid],
    [1, g.stoneDark],
  ]));
  ctx.strokeStyle = 'rgba(5,9,15,0.8)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // radial block joints
  ctx.strokeStyle = 'rgba(8,12,18,0.42)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 22, 7 + Math.sin(a) * 12.6);
    ctx.lineTo(Math.cos(a) * 33, 7 + Math.sin(a) * 19);
    ctx.stroke();
  }
  // moonlit rim
  ctx.strokeStyle = 'rgba(238,248,255,0.5)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-31, 2);
  ctx.lineTo(-27, -7);
  ctx.stroke();

  // iron deck plate
  fillPoly(ctx, octPoints(24, 13.5, 4.5), linearGrad(ctx, -22, -8, 22, 18, [
    [0, g.ironHi],
    [0.45, g.ironMid],
    [1, g.ironDark],
  ]));
  ctx.strokeStyle = alpha(g.band, 0.72);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8 + 0.2;
    fillEllipse(ctx, Math.cos(a) * 20.6, 4.5 + Math.sin(a) * 11, 1.35, 1.35, alpha(g.bandHi, 0.92));
  }
  // magma cracks / rune inlays on the stone
  if (A) {
    ctx.strokeStyle = alpha('#ff9a52', 0.85);
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const a = i * 1.28 + 0.4;
      let px = Math.cos(a) * 24;
      let py = 7 + Math.sin(a) * 13;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let k = 0; k < 3; k++) {
        px += Math.cos(a + 0.5) * 3.4;
        py += Math.sin(a + 0.5) * 2.2;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    bakedGlow(ctx, 0, 8, 44, '#ff7a3c', 0.22);
  } else if (B) {
    ctx.save();
    ctx.strokeStyle = alpha(g.band, 0.8);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 7, 29, 16, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      runeGlyph(ctx, -20 + i * 10, 20.4 + Math.abs(i - 2) * -1.2, 2.6, alpha(g.band, 0.85), i % 2 ? 'diamond' : 'arrow');
    }
    ctx.restore();
  } else if (lvl >= 2) {
    ctx.strokeStyle = alpha(g.band, 0.6);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 7, 29, 16, 0, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  // --- Turntable & carriage cradle ------------------------------------
  softBlob(ctx, 2, pivotY + 10, 22, 9, '#02050c', 0.58);
  fillEllipse(ctx, 0, pivotY + 5.4, 16.5, 8.6, g.ironDeep);
  fillEllipse(ctx, 0, pivotY + 4.4, 15.6, 7.8, linearGrad(ctx, -14, pivotY - 4, 14, pivotY + 12, [
    [0, g.ironHi],
    [0.5, g.ironMid],
    [1, g.ironDark],
  ]));
  ctx.beginPath();
  ctx.ellipse(0, pivotY + 4.4, 13, 6.4, 0, 0, TAU);
  ctx.strokeStyle = alpha(g.band, 0.8);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    fillEllipse(ctx, Math.cos(a) * 11.2, pivotY + 4.4 + Math.sin(a) * 5.4, 1.15, 1.15, alpha(g.bandHi, 0.9));
  }
  // recoil pistons either side of the cradle
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * 10.5, pivotY + 4);
    ctx.rotate(s * 0.55);
    ctx.fillStyle = g.ironDeep;
    ctx.beginPath();
    rr(ctx, -2.4, -2.4, 15, 4.8, 2);
    ctx.fill();
    ctx.fillStyle = linearGrad(ctx, 0, -2.4, 0, 2.4, [
      [0, g.ironHi],
      [0.5, g.ironMid],
      [1, g.ironDark],
    ]);
    ctx.beginPath();
    rr(ctx, -1.6, -1.8, 13, 3.6, 1.8);
    ctx.fill();
    ctx.fillStyle = alpha(g.band, 0.9);
    ctx.beginPath();
    rr(ctx, 8, -2.4, 3.2, 4.8, 1.2);
    ctx.fill();
    ctx.restore();
  }
  // carriage wheels peeking out
  for (const s of [-1, 1]) {
    const wx = s * 19;
    const wy = pivotY + 12;
    softBlob(ctx, wx + 1.5, wy + 2, 10, 7, '#02050c', 0.55);
    fillEllipse(ctx, wx, wy, 8.4, 7.6, g.ironDeep);
    fillEllipse(ctx, wx, wy, 7, 6.2, g.ironDark);
    fillEllipse(ctx, wx, wy, 4.6, 4.2, g.ironMid);
    ctx.strokeStyle = alpha(g.band, 0.8);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(wx, wy, 6.2, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI + 0.4;
      ctx.beginPath();
      ctx.moveTo(wx - Math.cos(a) * 5, wy - Math.sin(a) * 4.4);
      ctx.lineTo(wx + Math.cos(a) * 5, wy + Math.sin(a) * 4.4);
      ctx.stroke();
    }
    fillEllipse(ctx, wx, wy, 1.9, 1.8, g.bandHi);
  }

  // --- Tier-specific kit ----------------------------------------------
  if (lvl === 1) {
    // coal heap left, shot pile right
    softBlob(ctx, -23, 9, 14, 8, '#080607', 0.6);
    fillPoly(ctx, [-31, 11, -27, 5.4, -22, 3.6, -16, 5.4, -13, 10.4, -21, 13], '#241b18');
    bakedGlow(ctx, -22, 7.4, 16, '#ff8a4a', 0.7);
    fillEllipse(ctx, -23, 7, 4.6, 2.8, '#ff9a52');
    fillEllipse(ctx, -24, 6.4, 2.4, 1.4, '#ffe6ac');
    sparkle(ctx, -27, 3.4, 1.8, 0.2, 0.24);
    ctx.fillStyle = 'rgba(255,220,150,0.85)';
    ctx.fill();
    cannonball(ctx, 20, 9, 5.6);
    cannonball(ctx, 25, 12, 5);
    cannonball(ctx, 17, 13, 4.4);
    // snow on the rim
    softBlob(ctx, 27, 19, 8, 4, ST.snowHi, 0.85);
    softBlob(ctx, -12, 23, 9, 3.6, ST.snowLight, 0.75);
  } else if (lvl === 2) {
    // supplies: ammo crate with shells, banner pole, coal heap
    softBlob(ctx, 23, 12, 14, 8, '#080607', 0.55);
    fillPoly(ctx, [13, 10, 15, 4, 30, 4, 32, 10, 30, 16, 14, 16], linearGrad(ctx, 14, 4, 31, 16, [
      [0, '#a17a53'],
      [0.5, '#644a33'],
      [1, '#2f2118'],
    ]));
    ctx.strokeStyle = 'rgba(20,13,8,0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = g.ironMid;
    ctx.beginPath();
    rr(ctx, 14, 6, 18, 2.4, 1);
    ctx.fill();
    shell(ctx, 18, 6, 0.72, g.band, g.ironMid);
    shell(ctx, 23, 5, 0.7, g.band, g.ironMid);
    shell(ctx, 28, 6, 0.7, g.band, g.ironMid);
    // coal
    fillPoly(ctx, [-32, 11, -28, 5, -22, 3.4, -16, 5.4, -13, 10.4, -21, 13], '#241b18');
    bakedGlow(ctx, -22, 7.6, 18, '#ff8a4a', 0.78);
    fillEllipse(ctx, -22.6, 7.2, 5.4, 3, '#ff9a52');
    fillEllipse(ctx, -23.6, 6.6, 2.8, 1.5, '#ffe6ac');
    // banner
    ctx.fillStyle = '#3a2a1f';
    ctx.beginPath();
    rr(ctx, -33, -42, 3.4, 52, 1.6);
    ctx.fill();
    ctx.fillStyle = ST.woodHi;
    ctx.beginPath();
    rr(ctx, -33, -42, 1.4, 52, 0.7);
    ctx.fill();
    fillEllipse(ctx, -31.4, -43.6, 3, 3, g.band);
    fillEllipse(ctx, -31.8, -44.2, 1.6, 1.6, g.bandHi);
    fillPoly(ctx, [-30, -39, -15, -36, -17, -30, -13, -24, -17, -20, -15, -12, -30, -14], linearGrad(ctx, -30, -39, -15, -14, [
      [0, g.clothA],
      [0.55, g.clothB],
      [1, '#1c0c08'],
    ]));
    ctx.strokeStyle = alpha(g.band, 0.82);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-28, -36);
    ctx.quadraticCurveTo(-22, -32, -27, -24);
    ctx.stroke();
    runeGlyph(ctx, -22.4, -27, 3.4, alpha(g.bandHi, 0.9), 'flame');
    softBlob(ctx, 27, 18, 8, 4, ST.snowHi, 0.86);
    softBlob(ctx, -10, 24, 10, 3.6, ST.snowLight, 0.72);
  } else {
    // L3 + masteries: furnace, bigger ammo, panoply
    if (A) {
      // Dragonfire: furnace belly, dragon wings, tail, charred boulders
      // wings (behind)
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(s * 17, -18);
        ctx.rotate(s * -0.34);
        fillPoly(
          ctx,
          [0, 4, s * 4, -10, s * 15, -25, s * 25, -30, s * 22, -20, s * 26, -14, s * 18, -12, s * 19, -4, s * 10, -3, s * 8, 6],
          linearGrad(ctx, 0, -30, s * 22, 4, [
            [0, '#d67a44'],
            [0.5, '#8b3d24'],
            [1, '#3a150e'],
          ]),
        );
        ctx.strokeStyle = alpha('#ffc078', 0.55);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(s * 4, -8);
        ctx.lineTo(s * 17, -24);
        ctx.moveTo(s * 8, -6);
        ctx.lineTo(s * 21, -19);
        ctx.moveTo(s * 9, -1);
        ctx.lineTo(s * 18, -9);
        ctx.stroke();
        ctx.restore();
      }
      // tail curling on the right
      ctx.strokeStyle = '#7a3a24';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(26, 2);
      ctx.quadraticCurveTo(37, 6, 35, 15);
      ctx.quadraticCurveTo(32, 21, 26, 18);
      ctx.stroke();
      ctx.strokeStyle = '#d68552';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(27, 0.6);
      ctx.quadraticCurveTo(36, 5, 34.2, 14);
      ctx.stroke();
      // furnace belly at the back-left
      softBlob(ctx, -19, -10, 16, 16, '#02050c', 0.6);
      fillEllipse(ctx, -19, -9, 13, 12.5, '#2a1410');
      fillEllipse(ctx, -19, -10, 12, 11.6, linearGrad(ctx, -30, -22, -8, 4, [
        [0, '#f0a36a'],
        [0.4, '#a14f2c'],
        [1, '#3a160e'],
      ]));
      // glowing vents
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        rr(ctx, -25 + i * 4.2, -12, 2.4, 8, 1.2);
        ctx.fillStyle = '#ffb266';
        ctx.fill();
      }
      bakedGlow(ctx, -19, -8, 22, '#ff8a44', 0.7);
      // furnace chimney
      ctx.fillStyle = '#3a1a12';
      ctx.beginPath();
      rr(ctx, -22, -29, 6, 9, 2);
      ctx.fill();
      fillEllipse(ctx, -19, -29, 4, 2.2, '#ffb066');
      bakedGlow(ctx, -19, -32, 13, '#ff9a52', 0.62);
      // charred rocks
      fillPoly(ctx, [29, 14, 34, 7, 41, 9, 38, 16, 32, 18], '#3a2420');
      fillPoly(ctx, [31, 11, 35, 8, 38, 11], alpha('#ff8a44', 0.5));
      // ammo: burning shells
      shell(ctx, 13, 8, 0.86, g.band, g.ironMid, 0.2);
      shell(ctx, 20, 9, 0.86, g.band, g.ironMid, -0.15);
      shell(ctx, 27, 11, 0.84, g.band, g.ironMid, 0.1);
      softBlob(ctx, 6, 20, 10, 4, ST.snowHi, 0.7);
    } else if (B) {
      // Siegebreaker: winch, chains, massive shells, rune band, spikes
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI + Math.PI * 0.25;
        const px = Math.cos(a) * 31;
        const py = 7 + Math.sin(a) * 17;
        fillPoly(ctx, [px - 4, py + 2, px + Math.cos(a) * 8, py + Math.sin(a) * 6, px + 4, py + 2 - Math.sin(a) * 1.5], '#1c2b40');
      }
      // winch drum at back-left
      softBlob(ctx, -20, -13, 16, 12, '#02050c', 0.6);
      fillEllipse(ctx, -20, -14, 12, 11, g.ironDeep);
      fillEllipse(ctx, -20, -15, 11, 10, linearGrad(ctx, -31, -25, -9, -5, [
        [0, '#c3d6ee'],
        [0.45, '#547198'],
        [1, '#1b2b42'],
      ]));
      ctx.strokeStyle = alpha(g.band, 0.9);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(-20, -15, 8, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#9a8762';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        ctx.beginPath();
        ctx.moveTo(-20, -15);
        ctx.lineTo(-20 + Math.cos(a) * 7.4, -15 + Math.sin(a) * 6.8);
        ctx.stroke();
      }
      fillEllipse(ctx, -20, -15, 3, 3, g.bandHi);
      // chain draped to the right
      ctx.strokeStyle = '#c9b07a';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(-12, -8);
      ctx.quadraticCurveTo(2, 2, 15, 6);
      ctx.stroke();
      ctx.setLineDash([]);
      // big shells in a rack
      shell(ctx, 15, 9, 0.92, g.band, g.ironMid, 0.12);
      shell(ctx, 21, 10, 0.94, g.band, g.ironMid, 0);
      shell(ctx, 27, 11, 0.92, g.band, g.ironMid, -0.12);
      fillPoly(ctx, [10, 12, 33, 12, 31, 16, 12, 16], '#3e2c1e');
      // banner
      ctx.fillStyle = '#2b241d';
      ctx.beginPath();
      rr(ctx, 31, -44, 3.2, 55, 1.5);
      ctx.fill();
      fillEllipse(ctx, 32.6, -45, 3, 3, g.band);
      fillPoly(ctx, [33, -40, 18, -38, 20, -31, 16, -26, 20, -21, 17, -13, 33, -16], linearGrad(ctx, 33, -40, 18, -13, [
        [0, g.clothA],
        [0.6, g.clothB],
        [1, '#0d1829'],
      ]));
      runeGlyph(ctx, 24.4, -28, 3.6, alpha(g.bandHi, 0.9), 'diamond');
      softBlob(ctx, 4, 23, 12, 4, ST.snowHi, 0.78);
    } else {
      // Pyre Battery: furnace housing + chimney at back-left, big shells, banner
      softBlob(ctx, -20, -13, 16, 12, '#02050c', 0.6);
      fillEllipse(ctx, -20, -13, 12, 11.5, g.ironDeep);
      fillEllipse(ctx, -20, -14, 11, 10.6, linearGrad(ctx, -31, -24, -9, -4, [
        [0, g.ironHi],
        [0.45, g.ironMid],
        [1, g.ironDark],
      ]));
      ctx.strokeStyle = alpha(g.band, 0.86);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-20, -14, 8.6, 0, TAU);
      ctx.stroke();
      // furnace gate
      ctx.beginPath();
      ctx.moveTo(-25, -8);
      ctx.lineTo(-25, -14);
      ctx.quadraticCurveTo(-25, -19, -20, -19);
      ctx.quadraticCurveTo(-15, -19, -15, -14);
      ctx.lineTo(-15, -8);
      ctx.closePath();
      ctx.fillStyle = '#1a0e0a';
      ctx.fill();
      bakedGlow(ctx, -20, -12, 15, '#ff8a44', 0.85);
      fillEllipse(ctx, -20, -12.6, 3.2, 4.2, '#ffb25e');
      fillEllipse(ctx, -20.4, -12.4, 1.4, 2.2, '#fff1c4');
      // chimney
      ctx.fillStyle = g.ironDark;
      ctx.beginPath();
      rr(ctx, -23, -32, 6.4, 12, 2.2);
      ctx.fill();
      ctx.fillStyle = g.ironMid;
      ctx.beginPath();
      rr(ctx, -23, -32, 2.2, 12, 1);
      ctx.fill();
      fillEllipse(ctx, -19.8, -32.4, 4.2, 2.2, '#2a1c16');
      bakedGlow(ctx, -19.8, -34, 12, '#ff9a52', 0.55);
      // shells
      shell(ctx, 14, 8, 0.84, g.band, g.ironMid, 0.16);
      shell(ctx, 20, 9, 0.86, g.band, g.ironMid, 0);
      shell(ctx, 26, 10, 0.84, g.band, g.ironMid, -0.16);
      // banner
      ctx.fillStyle = '#3a2a1f';
      ctx.beginPath();
      rr(ctx, -33, -44, 3.4, 55, 1.6);
      ctx.fill();
      ctx.fillStyle = ST.woodHi;
      ctx.beginPath();
      rr(ctx, -33, -44, 1.4, 55, 0.7);
      ctx.fill();
      fillEllipse(ctx, -31.3, -45.4, 3.2, 3.2, g.band);
      fillEllipse(ctx, -31.8, -46, 1.7, 1.7, g.bandHi);
      fillPoly(ctx, [-30, -41, -14, -38, -16, -31, -12, -25, -16, -21, -14, -12, -30, -15], linearGrad(ctx, -30, -41, -14, -12, [
        [0, g.clothA],
        [0.55, g.clothB],
        [1, '#1c0c08'],
      ]));
      ctx.strokeStyle = alpha(g.band, 0.82);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-28, -38);
      ctx.quadraticCurveTo(-22, -33, -27, -24);
      ctx.stroke();
      runeGlyph(ctx, -22.2, -28, 3.6, alpha(g.bandHi, 0.9), 'flame');
      softBlob(ctx, 6, 23, 12, 4, ST.snowHi, 0.8);
      softBlob(ctx, -2, 24, 8, 3, ST.snowLight, 0.65);
    }
    // snow on the platform rim
    softBlob(ctx, 31, 17, 8, 4.4, ST.snowHi, 0.86);
    softBlob(ctx, -8, 25, 10, 3.6, ST.snowLight, 0.75);
  }
  void plinth;
}

/* ------------------------------------------------------------------ */
/* Head — the barrel                                                   */
/* ------------------------------------------------------------------ */

function drawBarrel(ctx: CanvasRenderingContext2D, tier: TierKey): void {
  const lvl = levelOf(tier);
  const A = tier === '4a';
  const B = tier === '4b';
  const g = gunPal(tier);
  const len = lvl === 1 ? 28 : lvl === 2 ? 34 : lvl === 3 ? 40 : A ? 44 : 47;
  const h0 = lvl === 1 ? 8.2 : lvl === 2 ? 9.4 : lvl === 3 ? 10.8 : A ? 12.2 : 12.6;
  const h1 = lvl === 1 ? 5.8 : lvl === 2 ? 6.6 : lvl === 3 ? 7.4 : A ? 8.8 : 8.2;

  // --- rear counterweight / breech ------------------------------------
  softBlob(ctx, -8, 8, 18, 9, '#02050c', 0.55);
  if (B) {
    // heavy recoil spade fins
    fillPoly(ctx, [-10, -9, -23, -15, -20, -6, -25, 0, -20, 5, -23, 14, -10, 9], linearGrad(ctx, -24, -14, -8, 12, [
      [0, '#8ea9c9'],
      [0.45, '#3d5879'],
      [1, '#16273e'],
    ]));
    ctx.strokeStyle = alpha(g.band, 0.8);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-21, -12);
    ctx.lineTo(-13, -5);
    ctx.stroke();
  } else if (A) {
    // dragon tail-fin & horn at the breech
    fillPoly(ctx, [-8, -8, -22, -17, -16, -6, -20, 0, -15, 4, -20, 13, -7, 8], linearGrad(ctx, -23, -16, -8, 12, [
      [0, '#e89a62'],
      [0.45, '#a34e2b'],
      [1, '#42190f'],
    ]));
    ctx.strokeStyle = alpha('#ffd08a', 0.55);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-20, -15);
    ctx.lineTo(-11, -4);
    ctx.stroke();
  }
  // breech cap
  const br = lvl === 1 ? 8.4 : lvl === 2 ? 9.4 : lvl === 3 ? 10.6 : A ? 11.8 : 12;
  fillEllipse(ctx, -4.6, 0.6, br + 1.6, br + 1.6, g.ironDeep);
  const bg = ctx.createRadialGradient(-7, -4, 1, -4, 0, br + 2);
  bg.addColorStop(0, g.ironHi);
  bg.addColorStop(0.45, g.ironMid);
  bg.addColorStop(1, g.ironDeep);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(-4.6, 0, br, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = alpha(g.band, 0.76);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(-4.6, 0, br - 2.2, 0, TAU);
  ctx.stroke();
  fillEllipse(ctx, -4.6, 0, 2.6, 2.6, g.band);
  fillEllipse(ctx, -5.2, -0.8, 1.2, 1.2, g.bandHi);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    fillEllipse(ctx, -4.6 + Math.cos(a) * (br - 4.2), Math.sin(a) * (br - 4.2), 1, 1, alpha(g.bandHi, 0.85));
  }

  // --- barrel body ----------------------------------------------------
  const body = [-7, -h0, len - 2, -h1, len + 1.4, -h1 * 0.55, len + 1.4, h1 * 0.55, len - 2, h1, -7, h0, -12, h0 * 0.6, -12, -h0 * 0.6];
  fillPoly(ctx, body, linearGrad(ctx, 0, -h0, 0, h0, [
    [0, g.ironHi],
    [0.3, g.ironMid],
    [0.74, g.ironDark],
    [1, g.ironDeep],
  ]));
  ctx.strokeStyle = 'rgba(4,7,12,0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // top edge highlight
  ctx.strokeStyle = alpha('#fff4e2', 0.55);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-4, -h0 * 0.76);
  ctx.lineTo(len - 5, -h1 * 0.74);
  ctx.stroke();
  // underside shadow
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-2, h0 * 0.72);
  ctx.lineTo(len - 6, h1 * 0.72);
  ctx.stroke();

  // --- bands ----------------------------------------------------------
  const bandPositions: Array<{ x: number; w: number; kind: 'iron' | 'brass' | 'crown' }> =
    lvl === 1
      ? [{ x: 3, w: 4, kind: 'iron' }, { x: len - 6.4, w: 5, kind: 'brass' }]
      : lvl === 2
        ? [{ x: 2, w: 4.4, kind: 'iron' }, { x: len * 0.5, w: 4, kind: 'brass' }, { x: len - 7, w: 5.6, kind: 'brass' }]
        : lvl === 3
          ? [{ x: 1, w: 4.8, kind: 'iron' }, { x: len * 0.4, w: 4.4, kind: 'brass' }, { x: len - 8.2, w: 6.4, kind: 'brass' }]
          : A
            ? [{ x: 0, w: 5, kind: 'brass' }, { x: len * 0.36, w: 5.4, kind: 'iron' }, { x: len - 9, w: 7.4, kind: 'brass' }]
            : [{ x: 0, w: 5.4, kind: 'iron' }, { x: len * 0.3, w: 5.4, kind: 'brass' }, { x: len * 0.56, w: 4.4, kind: 'brass' }, { x: len - 9, w: 7.4, kind: 'brass' }];
  for (const band of bandPositions) {
    const t = band.x / len;
    const hh = h0 + (h1 - h0) * Math.min(1, Math.max(0, t)) + 1.2;
    const bx = band.x;
    const bw = band.w;
    const fill = band.kind === 'brass' ? linearGrad(ctx, bx, -hh, bx + bw, hh, [
      [0, g.bandHi],
      [0.34, g.band],
      [0.72, g.bandDark],
      [1, '#3a2810'],
    ]) : linearGrad(ctx, bx, -hh, bx + bw, hh, [
      [0, g.ironHi],
      [0.4, g.ironMid],
      [1, g.ironDeep],
    ]);
    ctx.fillStyle = fill;
    ctx.beginPath();
    rr(ctx, bx, -hh, bw, hh * 2, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(3,5,9,0.75)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // rivets
    for (const yy of [-hh * 0.52, 0, hh * 0.52]) {
      fillEllipse(ctx, bx + bw * 0.5, yy, 1.1, 1.1, alpha(band.kind === 'brass' ? '#fff2ce' : '#e3edf7', 0.9));
    }
  }

  // --- glowing rune channel ------------------------------------------
  if (lvl >= 2 || A || B) {
    const x0 = 8;
    const x1 = len - 10;
    ctx.strokeStyle = alpha(g.glow, 0.85);
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const xx = x0 + (i + 0.5) * ((x1 - x0) / 3);
      if (i === 1) runeGlyph(ctx, xx, 1.4, 2.6, alpha(g.glowHot, 0.95), A ? 'flame' : B ? 'diamond' : 'star');
      else if (i === 0) runeGlyph(ctx, xx, 1.4, 2.4, alpha(g.glow, 0.9), 'arrow');
      else runeGlyph(ctx, xx, 1.4, 2.4, alpha(g.glow, 0.9), 'diamond');
    }
    bakedGlow(ctx, (x0 + x1) / 2, 1.4, 13, g.glow, 0.3);
  }

  // --- muzzle ---------------------------------------------------------
  const mr = h1 + 1.6;
  fillEllipse(ctx, len + 1.8, 0, 4.8, mr + 1.4, '#0b0f15');
  fillEllipse(ctx, len + 1, 0, 4.4, mr, linearGrad(ctx, len - 2, -mr, len + 4, mr, [
    [0, g.bandHi],
    [0.38, g.band],
    [0.76, g.bandDark],
    [1, '#2b1d0c'],
  ]));
  // bore
  fillEllipse(ctx, len + 2.4, 0, 2.6, h1 * 0.62, '#04060a');
  // inner ember glow
  const glowA = lvl >= 2 || A ? 0.95 : 0.6;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const mg = ctx.createRadialGradient(len + 1, 0, 0, len + 1, 0, 10);
  mg.addColorStop(0, alpha(g.glowHot, glowA));
  mg.addColorStop(0.4, alpha(g.glow, 0.7));
  mg.addColorStop(1, alpha(g.glow, 0));
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.ellipse(len + 1.4, 0, 12, 8.4, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  fillEllipse(ctx, len + 2.2, 0, 1.6, h1 * 0.36, alpha(g.glowHot, 0.95));

  // muzzle teeth / crown / spikes
  if (A) {
    // dragon fangs around the maw
    for (const s of [-1, 1]) {
      fillPoly(ctx, [len - 1, s * (mr - 0.6), len + 5.4, s * (mr + 4.6), len + 3.4, s * (mr - 1.4)], '#ffe7b4');
      fillPoly(ctx, [len - 5.4, s * (mr - 1.6), len - 1.6, s * (mr + 3.4), len - 2.8, s * (mr - 1.2)], '#f5c67e');
    }
    // horns sweeping back from the muzzle
    fillPoly(ctx, [len - 10, -mr + 0.4, len - 21, -mr - 7.4, len - 16, -mr - 1.2, len - 13, -mr + 1.4], '#2e1a13');
    fillPoly(ctx, [len - 10, mr - 0.4, len - 21, mr + 7.4, len - 16, mr + 1.2, len - 13, mr - 1.4], '#2e1a13');
    // scale ridges along the top
    ctx.strokeStyle = alpha('#ffd08a', 0.45);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) {
      const sx = 8 + i * 6.4;
      ctx.beginPath();
      ctx.arc(sx, -h0 + 2.4, 4.4, Math.PI * 1.12, Math.PI * 1.86);
      ctx.stroke();
    }
  } else if (B) {
    // iron spikes ringing the muzzle + rune crown on top
    for (const s of [-1, 1]) {
      fillPoly(ctx, [len - 2.6, s * (mr - 0.8), len + 6.6, s * (mr + 5.2), len + 2.8, s * (mr - 1.8)], linearGrad(ctx, len, s * mr, len + 6, s * (mr + 5), [
        [0, '#dbe9fa'],
        [0.5, '#6b86a8'],
        [1, '#223550'],
      ]));
      fillPoly(ctx, [len - 7, s * (mr - 1.4), len - 1, s * (mr + 4.4), len - 2.4, s * (mr - 1.2)], '#324b6b');
    }
    // golden sight / hammer on top
    fillPoly(ctx, [len - 10, -h0 - 0.6, len - 7, -h0 - 5.4, len - 2, -h0 - 4.4, len - 2.2, -h0 + 0.8], g.band);
    fillEllipse(ctx, len - 5.6, -h0 - 5, 2.2, 2.2, g.bandHi);
  } else if (lvl >= 3) {
    // Pyre Battery: iron crown teeth
    for (const s of [-1, 1]) {
      fillPoly(ctx, [len - 4, s * (mr - 1), len + 4.4, s * (mr + 3.8), len + 0.6, s * (mr - 2)], g.ironHi);
      fillPoly(ctx, [len - 9, s * (mr - 0.4), len - 4, s * (mr + 4), len - 5.6, s * (mr - 1)], g.ironMid);
    }
  } else if (lvl === 2) {
    // brass brace & sight
    fillPoly(ctx, [len - 8, -h0 - 0.4, len - 5, -h0 - 4.4, len - 3, -h0 - 4, len - 5, -h0 + 0.6], g.band);
    fillEllipse(ctx, len - 5, -h0 - 4.4, 1.5, 1.5, g.bandHi);
  }

  // --- fuse / vent ----------------------------------------------------
  if (A) {
    // exhaust pipes on the back
    ctx.strokeStyle = '#3a1c14';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-8, -h0 * 0.7);
    ctx.quadraticCurveTo(-14, -h0 - 6, -20, -h0 - 4.4);
    ctx.stroke();
    bakedGlow(ctx, -21, -h0 - 4.2, 9, '#ff9a52', 0.7);
  } else {
    // fuse pipe with ember
    fillPoly(ctx, [-11, -h0 * 0.8, -12.6, -h0 - 6.4, -8.4, -h0 - 6.4, -7, -h0 * 0.8], g.ironMid);
    fillEllipse(ctx, -10.5, -h0 - 6.6, 2.2, 1.8, g.glow);
    bakedGlow(ctx, -10.5, -h0 - 7.4, 10, g.glow, 0.7);
    sparkle(ctx, -10.5, -h0 - 8.4, 2.4, 0.3, 0.24);
    ctx.fillStyle = alpha(g.glowHot, 0.95);
    ctx.fill();
  }

  // extra glow halo at the breech
  bakedGlow(ctx, len - 2, 0, lvl >= 3 || A ? 20 : 14, g.glow, 0.3);
}

export const mortarArt: FamilyArt = {
  pivot: {
    1: { x: 0, y: -27 },
    2: { x: 0, y: -30 },
    3: { x: 0, y: -32 },
    '4a': { x: 0, y: -34 },
    '4b': { x: 0, y: -35 },
  },
  headMode: 'aim',
  drawBase,
  drawHead: drawBarrel,
};

export { brightDot };
