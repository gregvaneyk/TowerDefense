/**
 * Static decorative art: pine forests, boulders and rune-stones, ruins,
 * snow tufts, the two gates (the cold breach and the Bastion gatehouse),
 * and the iron brazier posts.
 */
import type { MapDef } from '../game/types';
import { Rng } from './rng';
import type { Torch } from './mapTypes';
import { alpha, mixHex, type BiomePalette } from './palette';
import {
  clamp,
  fillEllipse,
  fillPoly,
  linearGrad,
  polygon,
  radialGrad,
  rr,
  sparkle,
  TAU,
} from './geom';
import { softBlob, speck } from './terrain';

/* ------------------------------------------------------------------ */
/* Pines                                                               */
/* ------------------------------------------------------------------ */

export function drawPine(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rng: Rng,
  pal: BiomePalette,
  snow = 1,
): void {
  // Long soft shadow thrown toward the lower-right.
  softBlob(ctx, x + r * 0.45, y + r * 0.55, r * 1.55, r * 0.85, pal.vignette, 0.58, 0.12);
  fillEllipse(ctx, x + r * 0.3, y + r * 0.42, r * 0.9, r * 0.48, 'rgba(2,5,12,0.5)', 0.12);

  // Stub of trunk peeking out below the lowest boughs.
  fillEllipse(ctx, x + 1, y + r * 0.34, r * 0.15, r * 0.2, '#2a1c18');
  fillEllipse(ctx, x - 1, y + r * 0.34, r * 0.09, r * 0.18, '#5b3d2c');

  const baseRot = rng.angle();
  type Tier = { dy: number; R: number; light: string; dark: string; snowA: number };
  const tiers: Tier[] = [
    { dy: r * 0.2, R: r * 1.02, light: pal.pineMid, dark: pal.pineDark, snowA: 0.52 * snow },
    { dy: r * -0.04, R: r * 0.82, light: mixHex(pal.pineMid, pal.pineLight, 0.55), dark: pal.pineMid, snowA: 0.68 * snow },
    { dy: r * -0.28, R: r * 0.6, light: pal.pineLight, dark: pal.pineMid, snowA: 0.82 * snow },
    { dy: r * -0.48, R: r * 0.38, light: mixHex(pal.pineLight, pal.pineTip, 0.45), dark: pal.pineLight, snowA: 0.95 * snow },
  ];

  for (let t = 0; t < tiers.length; t++) {
    const tier = tiers[t];
    const spikes = 9;
    const rot = baseRot + t * 0.32;
    const cy = y + tier.dy;
    // Jagged bough silhouette.
    const pts: number[] = [];
    for (let i = 0; i < spikes * 2; i++) {
      const a = rot + (i / (spikes * 2)) * TAU;
      const base = i % 2 === 0 ? tier.R : tier.R * 0.5;
      const rr2 = base * (1 + (rng.next() * 2 - 1) * 0.16);
      pts.push(x + Math.cos(a) * rr2, cy + Math.sin(a) * rr2);
    }
    const g = linearGrad(ctx, x - tier.R * 0.8, cy - tier.R * 0.9, x + tier.R * 0.8, cy + tier.R * 0.9, [
      [0, tier.light],
      [0.55, tier.dark],
      [1, mixHex(tier.dark, pal.pineDark, 0.5)],
    ]);
    polygon(ctx, pts);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = alpha(pal.vignette, 0.55);
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Bough veins radiating out from the crown.
    for (let i = 0; i < spikes; i++) {
      const a = rot + (i / spikes) * TAU + rng.range(-0.08, 0.08);
      const len = (i % 2 === 0 ? tier.R * 0.92 : tier.R * 0.8) * rng.range(0.82, 1);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * tier.R * 0.12, cy + Math.sin(a) * tier.R * 0.12);
      ctx.lineTo(x + Math.cos(a) * len, cy + Math.sin(a) * len);
      ctx.strokeStyle = alpha(tier.light, 0.4);
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Snow load sitting on the moonward (upper-left) boughs.
    const spts: number[] = [];
    for (let i = 0; i < spikes * 2; i++) {
      const a = rot + 0.16 + (i / (spikes * 2)) * TAU;
      const base = i % 2 === 0 ? tier.R * 0.8 : tier.R * 0.42;
      const rr2 = base * (1 + (rng.next() * 2 - 1) * 0.22);
      spts.push(x - tier.R * 0.14 + Math.cos(a) * rr2, cy - tier.R * 0.18 + Math.sin(a) * rr2);
    }
    polygon(ctx, spts);
    const sg = linearGrad(ctx, x - tier.R, cy - tier.R, x + tier.R * 0.4, cy + tier.R * 0.5, [
      [0, alpha(pal.snowHi, Math.min(1, 0.95 * tier.snowA + 0.12))],
      [0.55, alpha(pal.snowLight, 0.74 * tier.snowA)],
      [1, alpha(pal.snowLight, 0.05)],
    ]);
    ctx.fillStyle = sg;
    ctx.fill();

    // Bright snow dabs on a few individual bough tips.
    for (let i = 0; i < 4; i++) {
      const a = rng.range(Math.PI * 0.85, Math.PI * 1.75);
      const rad = tier.R * rng.range(0.55, 0.95);
      speck(ctx, x + Math.cos(a) * rad, cy + Math.sin(a) * rad, rng.range(1.6, 3.6), rng.range(1.2, 2.6), alpha(pal.snowHi, 0.9 * tier.snowA), rng.range(-0.6, 0.6));
    }
  }

  // A cool rim-light kiss on the top-left of the crown.
  speck(ctx, x - r * 0.28, y - r * 0.52, r * 0.22, r * 0.12, alpha(pal.snowHi, 0.8), -0.5);
}

/** A bare, snow-laden dead tree for variety at the forest edge. */
function drawSnag(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rng: Rng, pal: BiomePalette): void {
  softBlob(ctx, x + r * 0.4, y + r * 0.5, r * 1.3, r * 0.7, pal.vignette, 0.5);
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  const trunk = '#1c1a22';
  // trunk
  ctx.strokeStyle = '#2a2530';
  ctx.lineWidth = r * 0.22;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.45);
  ctx.quadraticCurveTo(-r * 0.1, 0, r * 0.06, -r * 0.55);
  ctx.stroke();
  ctx.strokeStyle = alpha(pal.pineTip, 0.35);
  ctx.lineWidth = r * 0.07;
  ctx.beginPath();
  ctx.moveTo(-r * 0.06, r * 0.3);
  ctx.quadraticCurveTo(-r * 0.14, 0, r * 0.0, -r * 0.5);
  ctx.stroke();
  // branches
  for (let i = 0; i < 5; i++) {
    const by = r * rng.range(-0.5, 0.05);
    const dir = rng.sign();
    const len = r * rng.range(0.4, 0.85);
    ctx.strokeStyle = '#2a2530';
    ctx.lineWidth = r * rng.range(0.07, 0.13);
    ctx.beginPath();
    ctx.moveTo(0, by);
    ctx.quadraticCurveTo(dir * len * 0.5, by - r * 0.2, dir * len, by - r * rng.range(0.1, 0.45));
    ctx.stroke();
    ctx.strokeStyle = alpha(pal.snowHi, 0.78);
    ctx.lineWidth = r * 0.07;
    ctx.beginPath();
    ctx.moveTo(dir * len * 0.25, by - r * 0.1);
    ctx.quadraticCurveTo(dir * len * 0.55, by - r * 0.22, dir * len * 0.92, by - r * rng.range(0.16, 0.42));
    ctx.stroke();
  }
  ctx.restore();
  void trunk;
}

function drawForestCell(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rng: Rng,
  pal: BiomePalette,
  cell: number,
): void {
  // Deep, cool forest floor under the trees.
  softBlob(ctx, cx + 2, cy + 4, cell * 0.78, cell * 0.6, pal.vignette, 0.58);
  softBlob(ctx, cx, cy, cell * 0.62, cell * 0.48, pal.pineDark, 0.7);
  // small snowy clearing patches
  for (let i = 0; i < 2; i++) {
    softBlob(ctx, cx + rng.range(-14, 14), cy + rng.range(-10, 10), rng.range(8, 16), rng.range(4, 8), pal.snowMid, 0.32);
  }

  const count = rng.int(2, 3);
  const trees: Array<{ x: number; y: number; r: number; snag: boolean }> = [];
  for (let i = 0; i < count; i++) {
    const ang = rng.angle();
    const rad = rng.range(2, 12);
    let tx = cx + Math.cos(ang) * rad;
    let ty = cy + Math.sin(ang) * rad * 0.7;
    // keep trees off the very border of the cell so boughs do not cover the lane
    tx = clamp(tx, cx - 12, cx + 12);
    ty = clamp(ty, cy - 9, cy + 9);
    trees.push({
      x: tx,
      y: ty,
      r: rng.range(16, 24.5) * (i === 0 ? 1.06 : 0.92),
      snag: rng.chance(0.13),
    });
  }
  // ferns / saplings tucked at the edge
  if (rng.chance(0.7)) {
    const sx = cx + rng.range(-16, 16);
    const sy = cy + rng.range(8, 15);
    drawPine(ctx, sx, sy, rng.range(7, 10), rng, pal, 0.9);
  }
  trees.sort((a, b) => a.y - b.y);
  for (const t of trees) {
    if (t.snag) drawSnag(ctx, t.x, t.y, t.r, rng, pal);
    else drawPine(ctx, t.x, t.y, t.r, rng, pal, 1);
  }
}

/* ------------------------------------------------------------------ */
/* Boulders, rune-stones & ruins                                       */
/* ------------------------------------------------------------------ */

export function drawBoulder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rng: Rng,
  pal: BiomePalette,
  snow = 1,
): void {
  softBlob(ctx, x + r * 0.35, y + r * 0.42, r * 1.35, r * 0.8, pal.vignette, 0.62);
  const rot = rng.range(-0.4, 0.4);
  const n = 8;
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const k = rng.range(0.82, 1.14);
    const px = Math.cos(a) * r * 1.12 * k;
    const py = Math.sin(a) * r * 0.84 * k;
    pts.push(x + px * Math.cos(rot) - py * Math.sin(rot), y + px * Math.sin(rot) + py * Math.cos(rot));
  }
  polygon(ctx, pts);
  const g = linearGrad(ctx, x - r, y - r, x + r * 0.9, y + r * 0.9, [
    [0, pal.rockHi],
    [0.28, pal.rockLight],
    [0.68, pal.rockMid],
    [1, pal.rockDeep],
  ]);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = alpha(pal.rockDeep, 0.8);
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Faceted top plane catching the moon.
  ctx.save();
  ctx.translate(x - r * 0.16, y - r * 0.3);
  ctx.rotate(rot);
  const top: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    top.push(Math.cos(a) * r * 0.66 * rng.range(0.8, 1.1), Math.sin(a) * r * 0.36 * rng.range(0.8, 1.1));
  }
  polygon(ctx, top);
  ctx.fillStyle = alpha(pal.rockHi, 0.46);
  ctx.fill();
  ctx.restore();

  // Cracks & moss shadow.
  ctx.strokeStyle = alpha(pal.rockDeep, 0.75);
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 2; i++) {
    let px = x + rng.range(-r * 0.4, r * 0.4);
    let py = y + rng.range(-r * 0.2, r * 0.4);
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let k = 0; k < 3; k++) {
      px += rng.range(-r * 0.26, r * 0.26);
      py += rng.range(0, r * 0.24);
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Snow cap crowning the top-left shoulder.
  if (snow > 0) {
    const cap: number[] = [];
    const cw = r * 0.94;
    cap.push(x - cw * 0.82, y - r * 0.12);
    cap.push(x - cw * 0.62, y - r * 0.62);
    cap.push(x - cw * 0.1, y - r * 0.82);
    cap.push(x + cw * 0.46, y - r * 0.62);
    cap.push(x + cw * 0.36, y - r * 0.3);
    cap.push(x + cw * 0.05, y - r * 0.4);
    cap.push(x - cw * 0.2, y - r * 0.16);
    cap.push(x - cw * 0.55, y - r * 0.24);
    polygon(ctx, cap);
    const sg = linearGrad(ctx, x - r, y - r, x + r * 0.2, y, [
      [0, alpha(pal.snowHi, 0.96 * snow)],
      [0.6, alpha(pal.snowLight, 0.86 * snow)],
      [1, alpha(pal.snowMid, 0.6 * snow)],
    ]);
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.strokeStyle = alpha(pal.snowHi, 0.5 * snow);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

/** Tall carved stone with a softly glowing rune. */
export function drawRuneStone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  w: number,
  rng: Rng,
  pal: BiomePalette,
  glow: string,
  lean = 0,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  softBlob(ctx, w * 0.5, 4, w * 1.5, w * 0.62, pal.vignette, 0.6);
  // snow mound at the foot
  fillEllipse(ctx, 0, 2, w * 0.95, w * 0.32, pal.snowLight);
  fillEllipse(ctx, -w * 0.2, -1, w * 0.72, w * 0.24, pal.snowHi);
  // plinth
  ctx.fillStyle = pal.rockDark;
  ctx.beginPath();
  rr(ctx, -w * 0.72, -h * 0.1, w * 1.44, h * 0.14 + 4, 2.5);
  ctx.fill();
  ctx.fillStyle = pal.rockMid;
  ctx.beginPath();
  rr(ctx, -w * 0.66, -h * 0.14, w * 1.32, h * 0.1, 2);
  ctx.fill();
  // shaft — tapered with a fractured crown
  const topY = -h;
  const pts = [
    -w * 0.56,
    -h * 0.1,
    -w * 0.47,
    -h * 0.72,
    -w * 0.38,
    -h * 0.8,
    -w * 0.28,
    topY + h * 0.06,
    -w * 0.06,
    topY,
    w * 0.12,
    topY + h * 0.1,
    w * 0.32,
    topY + h * 0.04,
    w * 0.46,
    -h * 0.7,
    w * 0.56,
    -h * 0.1,
  ];
  polygon(ctx, pts);
  const g = linearGrad(ctx, -w * 0.6, 0, w * 0.6, 0, [
    [0, pal.rockHi],
    [0.28, pal.rockLight],
    [0.68, pal.rockMid],
    [1, pal.rockDeep],
  ]);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = alpha(pal.rockDeep, 0.85);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // carved rune
  const gy = -h * 0.56;
  ctx.strokeStyle = alpha(glow, 0.9);
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.16, gy - h * 0.15);
  ctx.lineTo(w * 0.16, gy - h * 0.15);
  ctx.moveTo(0, gy - h * 0.15);
  ctx.lineTo(0, gy + h * 0.14);
  ctx.moveTo(-w * 0.15, gy + h * 0.03);
  ctx.lineTo(w * 0.15, gy + h * 0.03);
  ctx.moveTo(w * 0.1, gy + h * 0.06);
  ctx.lineTo(w * 0.2, gy + h * 0.15);
  ctx.stroke();
  softBlob(ctx, 0, gy, w * 1.05, h * 0.42, glow, 0.4);
  // snow cap on the crown
  const cap = [
    -w * 0.48,
    -h * 0.78,
    -w * 0.34,
    -h * 0.87,
    -w * 0.26,
    topY + h * 0.05,
    -w * 0.06,
    topY - 1,
    w * 0.12,
    topY + h * 0.1,
    w * 0.3,
    topY + h * 0.03,
    w * 0.46,
    -h * 0.74,
    w * 0.24,
    -h * 0.71,
    w * 0.06,
    -h * 0.78,
    -w * 0.16,
    -h * 0.71,
  ];
  polygon(ctx, cap);
  ctx.fillStyle = alpha(pal.snowHi, 0.92);
  ctx.fill();
  // crack lines
  ctx.strokeStyle = alpha(pal.rockDeep, 0.6);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.28, -h * 0.22);
  ctx.lineTo(w * 0.14, -h * 0.36);
  ctx.lineTo(w * 0.28, -h * 0.48);
  ctx.stroke();
  ctx.restore();
}

function drawRockCell(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rng: Rng,
  pal: BiomePalette,
  cell: number,
  accent: string,
): void {
  softBlob(ctx, cx + 3, cy + 4, cell * 0.72, cell * 0.56, pal.vignette, 0.46);
  softBlob(ctx, cx, cy, cell * 0.52, cell * 0.42, pal.snowShadow, 0.5);
  const ruin = rng.chance(0.42);
  if (ruin) {
    drawRuneStone(ctx, cx + rng.range(-6, 4), cy + 9, rng.range(30, 42), rng.range(13, 17), rng, pal, accent, rng.range(-0.12, 0.12));
    drawBoulder(ctx, cx + rng.range(10, 17), cy + rng.range(4, 11), rng.range(7, 11), rng, pal);
    if (rng.chance(0.6)) drawBoulder(ctx, cx - rng.range(12, 17), cy + rng.range(8, 13), rng.range(5, 8), rng, pal);
    // little snow-capped rubble blocks
    for (let i = 0; i < 2; i++) {
      const bx = cx + rng.range(-16, 16);
      const by = cy + rng.range(8, 15);
      ctx.fillStyle = pal.rockDark;
      ctx.beginPath();
      rr(ctx, bx - 6, by - 5, 12, 8, 1.5);
      ctx.fill();
      ctx.fillStyle = alpha(pal.snowLight, 0.9);
      ctx.beginPath();
      rr(ctx, bx - 5, by - 6, 10, 3.4, 1.6);
      ctx.fill();
    }
  } else {
    const n = rng.int(2, 3);
    const rocks: Array<{ x: number; y: number; r: number }> = [];
    for (let i = 0; i < n; i++) {
      rocks.push({
        x: cx + rng.range(-13, 13),
        y: cy + rng.range(-8, 9),
        r: i === 0 ? rng.range(17, 24) : rng.range(8, 14),
      });
    }
    rocks.sort((a, b) => a.y - b.y);
    for (const r of rocks) drawBoulder(ctx, r.x, r.y, r.r, rng, pal);
    for (let i = 0; i < 3; i++) {
      drawBoulder(ctx, cx + rng.range(-20, 20), cy + rng.range(8, 16), rng.range(3, 5.5), rng, pal, 0.8);
    }
  }
  // snow pillow hugging the rocks
  softBlob(ctx, cx + rng.range(-10, 10), cy + 13, rng.range(16, 24), rng.range(6, 10), pal.snowHi, 0.42);
}

function drawRuinCell(ctx: CanvasRenderingContext2D, cx: number, cy: number, rng: Rng, pal: BiomePalette, cell: number, accent: string): void {
  softBlob(ctx, cx + 3, cy + 5, cell * 0.75, cell * 0.6, pal.vignette, 0.5);
  // ruined wall blocks in a broken arc
  for (let i = 0; i < 4; i++) {
    const bx = cx + rng.range(-18, 18);
    const by = cy + rng.range(-8, 12);
    const w = rng.range(13, 22);
    const h = rng.range(10, 18);
    ctx.fillStyle = pal.rockDark;
    ctx.beginPath();
    rr(ctx, bx - w / 2, by - h / 2 + 3, w, h, 2.5);
    ctx.fill();
    ctx.fillStyle = linearGrad(ctx, bx - w / 2, by - h / 2, bx + w / 2, by + h / 2, [
      [0, pal.rockLight],
      [0.5, pal.rockMid],
      [1, pal.rockDark],
    ]);
    ctx.beginPath();
    rr(ctx, bx - w / 2, by - h / 2, w, h - 2, 2.5);
    ctx.fill();
    ctx.fillStyle = alpha(pal.snowHi, 0.9);
    ctx.beginPath();
    rr(ctx, bx - w / 2 + 1, by - h / 2 - 1.5, w - 2, 4.2, 2);
    ctx.fill();
    ctx.strokeStyle = alpha(pal.rockDeep, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.15, by - h * 0.3);
    ctx.lineTo(bx - w * 0.05, by + h * 0.3);
    ctx.stroke();
  }
  drawRuneStone(ctx, cx + rng.range(-10, 10), cy + 8, rng.range(22, 32), rng.range(11, 14), rng, pal, accent, rng.range(-0.2, 0.2));
}

/* ------------------------------------------------------------------ */
/* Open-ground scatter (kept tiny so build cells stay readable)        */
/* ------------------------------------------------------------------ */

function drawScatter(ctx: CanvasRenderingContext2D, map: MapDef, rng: Rng, pal: BiomePalette): void {
  const cs = map.cell;
  for (let cy = 0; cy < map.rows; cy++) {
    for (let cx = 0; cx < map.cols; cx++) {
      if (map.terrain[cy][cx] !== '.') continue;
      if (rng.chance(0.62)) {
        // corner-biased so cell centres remain clean for towers
        const ox = rng.chance(0.5) ? rng.range(-22, -12) : rng.range(12, 22);
        const oy = rng.chance(0.5) ? rng.range(-22, -12) : rng.range(12, 22);
        const x = (cx + 0.5) * cs + ox;
        const y = (cy + 0.5) * cs + oy;
        const kind = rng.next();
        if (kind < 0.45) {
          // frozen grass tuft
          for (let i = 0; i < rng.int(3, 5); i++) {
            const lean = rng.range(-4, 4);
            const len = rng.range(5, 11);
            ctx.strokeStyle = alpha(mixHex(pal.pineLight, pal.snowMid, 0.4), rng.range(0.55, 0.85));
            ctx.lineWidth = rng.range(0.9, 1.6);
            ctx.beginPath();
            ctx.moveTo(x + rng.range(-3, 3), y + 2);
            ctx.quadraticCurveTo(x + lean * 0.4, y - len * 0.5, x + lean, y - len);
            ctx.stroke();
          }
          speck(ctx, x - 1, y - 4, 2.6, 1.2, alpha(pal.snowHi, 0.75), 0.2);
        } else if (kind < 0.8) {
          // pebbles with snow caps
          for (let i = 0; i < rng.int(1, 3); i++) {
            const px = x + rng.range(-6, 6);
            const py = y + rng.range(-4, 4);
            const r = rng.range(2.4, 5);
            fillEllipse(ctx, px + 1.2, py + 1.6, r * 1.12, r * 0.7, alpha(pal.vignette, 0.5), 0.2);
            fillEllipse(ctx, px, py, r, r * 0.66, pal.rockMid, 0.2);
            fillEllipse(ctx, px - r * 0.15, py - r * 0.24, r * 0.72, r * 0.36, alpha(pal.rockLight, 0.8), 0.2);
            fillEllipse(ctx, px - r * 0.1, py - r * 0.38, r * 0.62, r * 0.26, alpha(pal.snowHi, 0.85), 0.15);
          }
        } else if (kind < 0.94) {
          // low snow-dusted shrub
          softBlob(ctx, x + 1.5, y + 2, 10, 6, pal.vignette, 0.42);
          for (let i = 0; i < 4; i++) {
            const a = rng.angle();
            const d = rng.range(0, 5);
            softBlob(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.5 - 1, rng.range(4, 7), rng.range(3, 5), mixHex(pal.pineMid, pal.pineLight, rng.next()), 0.85);
          }
          softBlob(ctx, x - 1.5, y - 2.5, 5, 2.6, pal.snowHi, 0.82);
        } else {
          // tiny rune-carved marker stone
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rng.range(-0.3, 0.3));
          fillEllipse(ctx, 2, 3, 7, 4, alpha(pal.vignette, 0.5));
          const g = linearGrad(ctx, -4, -9, 4, 5, [
            [0, pal.rockLight],
            [0.5, pal.rockMid],
            [1, pal.rockDark],
          ]);
          fillPoly(ctx, [-4, 3, -3.4, -6, -1, -9, 2.8, -7.4, 4, 3], g);
          ctx.strokeStyle = alpha(pal.rockDeep, 0.7);
          ctx.lineWidth = 1;
          ctx.stroke();
          fillPoly(ctx, [-2.6, -5, -0.8, -8, 1.8, -6.6, 2, -5.6, -0.4, -6.8, -1.8, -4.6], alpha(pal.snowHi, 0.9));
          ctx.strokeStyle = alpha(pal.accent, 0.85);
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(-1, -3.4);
          ctx.lineTo(1, -3.4);
          ctx.moveTo(0, -3.4);
          ctx.lineTo(0, 0.4);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }
}

function drawForestEdgeSnow(ctx: CanvasRenderingContext2D, map: MapDef, rng: Rng, pal: BiomePalette): void {
  // Soft snow banks piling against the forest floors.
  for (let y = 0; y < map.rows; y++) {
    for (let x = 0; x < map.cols; x++) {
      if (map.terrain[y][x] !== 'F') continue;
      const cx = (x + 0.5) * map.cell;
      const cy = (y + 0.5) * map.cell;
      for (let i = 0; i < 2; i++) {
        softBlob(ctx, cx + rng.range(-22, 22), cy + rng.range(-18, 18), rng.range(12, 28), rng.range(6, 12), pal.snowMid, rng.range(0.35, 0.55));
      }
      softBlob(ctx, cx + rng.range(-14, 14), cy + rng.range(8, 18), rng.range(10, 22), rng.range(4, 8), pal.snowHi, 0.36);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Gates                                                              */
/* ------------------------------------------------------------------ */

/** The cold breach where the dead spill into the pass. Returns its cold torches. */
export function drawEntryGate(
  ctx: CanvasRenderingContext2D,
  entry: { x: number; y: number; angle: number },
  pal: BiomePalette,
  rng: Rng,
): Torch[] {
  const torches: Torch[] = [];
  const x = Math.max(8, entry.x);
  const y = entry.y;
  ctx.save();
  ctx.translate(x, y);

  // Pool of sickly light spilling onto the snow.
  softBlob(ctx, 26, 0, 110, 86, pal.spirit, 0.3);
  softBlob(ctx, 12, 0, 46, 58, '#02040a', 0.95);

  // Rock/ice outcrop framing the maw, top and bottom.
  const drawCrag = (dir: number): void => {
    const pts = [
      -26,
      dir * 34,
      6,
      dir * 42,
      22,
      dir * 38,
      32,
      dir * 48,
      42,
      dir * 62,
      34,
      dir * 82,
      8,
      dir * 92,
      -26,
      dir * 96,
    ];
    polygon(ctx, pts);
    ctx.fillStyle = linearGrad(ctx, -20, dir * 40, 38, dir * 96, [
      [0, pal.rockMid],
      [0.45, pal.rockDark],
      [1, pal.rockDeep],
    ]);
    ctx.fill();
    ctx.strokeStyle = alpha(pal.rockDeep, 0.9);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // moonlit ice facets
    const facet = [
      2,
      dir * 46,
      20,
      dir * 42,
      28,
      dir * 52,
      16,
      dir * 64,
      2,
      dir * 62,
    ];
    fillPoly(ctx, facet, alpha(pal.iceLight, 0.32));
    // snow cap along the outer ridge
    const cap = [
      -22,
      dir * 78,
      4,
      dir * 88,
      24,
      dir * 76,
      32,
      dir * 60,
      38,
      dir * 62,
      30,
      dir * 82,
      8,
      dir * 94,
      -22,
      dir * 98,
    ];
    fillPoly(ctx, cap, alpha(pal.snowHi, 0.85));
    // icicles hanging into the opening
    for (let i = 0; i < 4; i++) {
      const ix = 22 + i * 7 + rng.range(-2, 2);
      const il = rng.range(10, 22);
      const iy = dir * 38;
      fillPoly(ctx, [ix - 3.4, iy, ix + 3.4, iy, ix + rng.range(-1, 1), iy - dir * il], alpha(pal.iceLight, 0.9));
      fillPoly(ctx, [ix - 1.4, iy, ix + 0.6, iy, ix, iy - dir * il * 0.7], alpha(pal.iceHi, 0.9));
    }
  };
  drawCrag(-1);
  drawCrag(1);

  // Dark maw swallowed by the cliff edge.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(2, 0, 22, 37, 0, 0, TAU);
  ctx.fillStyle = radialGrad(ctx, 8, 0, 2, 30, [
    [0, 'rgba(0,0,0,1)'],
    [0.55, 'rgba(2,7,14,0.98)'],
    [0.86, alpha(pal.iceDeep, 0.95)],
    [1, alpha(pal.spirit, 0.4)],
  ]);
  ctx.fill();
  ctx.restore();
  // Pale cold ring at the threshold.
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(9 + i * 5, 0, 13 + i * 2, 31 - i * 4, 0, -1.15, 1.15);
    ctx.strokeStyle = alpha(pal.spirit, 0.5 - i * 0.13);
    ctx.lineWidth = 1.6 - i * 0.3;
    ctx.stroke();
  }
  // Faint sigils spiralling out of the breach.
  for (let i = 0; i < 5; i++) {
    const a = rng.range(-0.9, 0.9);
    const px = 20 + rng.range(0, 10);
    const py = Math.sin(a) * 28;
    sparkle(ctx, px, py, rng.range(2, 4), rng.angle(), 0.3);
    ctx.fillStyle = alpha(pal.spirit, 0.75);
    ctx.fill();
  }
  // Dissolving bone-white ward stones at either side of the threshold.
  for (const sy of [-1, 1]) {
    ctx.save();
    ctx.translate(34, sy * 40);
    ctx.rotate(sy * 0.25);
    fillEllipse(ctx, 2, 4, 9, 5, alpha(pal.vignette, 0.6));
    const g = linearGrad(ctx, -6, -20, 7, 5, [
      [0, pal.rockLight],
      [0.45, pal.rockMid],
      [1, pal.rockDark],
    ]);
    fillPoly(ctx, [-6, 4, -5, -13, -1.5, -21, 4, -17, 6, -4, 6, 4], g);
    fillPoly(ctx, [-4.5, -13, -1, -20, 3, -16, 3.4, -13, -0.6, -16, -3.2, -11.4], alpha(pal.snowHi, 0.9));
    ctx.strokeStyle = alpha(pal.spirit, 0.9);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-1.5, -10);
    ctx.lineTo(2, -10);
    ctx.moveTo(0.2, -10);
    ctx.lineTo(0.2, -4.5);
    ctx.moveTo(-1.5, -6.5);
    ctx.lineTo(2, -6.5);
    ctx.stroke();
    softBlob(ctx, 0, -8, 12, 12, pal.spirit, 0.42);
    ctx.restore();
  }

  // Tattered ward-banner on a leaning pole (top side).
  ctx.save();
  ctx.translate(40, -50);
  ctx.rotate(0.16);
  fillEllipse(ctx, 2, 4, 9, 4, alpha(pal.vignette, 0.55));
  ctx.strokeStyle = '#3a2f2c';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(0, -36);
  ctx.stroke();
  ctx.strokeStyle = '#7a6552';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-0.8, 2);
  ctx.lineTo(-0.8, -35);
  ctx.stroke();
  fillPoly(
    ctx,
    [1, -35, 17, -31, 12, -25, 19, -19, 9, -17, 11, -11, 1, -13],
    linearGrad(ctx, 0, -35, 14, -12, [
      [0, '#27424c'],
      [1, '#0d1b24'],
    ]),
  );
  ctx.strokeStyle = alpha(pal.spirit, 0.5);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(5, -28);
  ctx.lineTo(10, -24);
  ctx.moveTo(6, -21);
  ctx.lineTo(11, -25);
  ctx.stroke();
  ctx.restore();

  // Cold braziers on the threshold stones.
  for (const sy of [-1, 1]) {
    ctx.save();
    ctx.translate(40, sy * 43);
    ctx.fillStyle = '#161b22';
    ctx.beginPath();
    rr(ctx, -2.2, -13, 4.4, 14, 2);
    ctx.fill();
    fillPoly(ctx, [-8, -18, 8, -18, 5.4, -11, -5.4, -11], '#232c36');
    fillPoly(ctx, [-8, -18, 8, -18, 7, -15.6, -7, -15.6], '#46586a');
    fillEllipse(ctx, 0, -17.4, 5.4, 2.2, alpha(pal.spirit, 0.9));
    fillEllipse(ctx, -1, -17.8, 2.6, 1.1, '#e8ffff');
    ctx.restore();
    torches.push({ x: x + 40, y: y + sy * 43 - 22, phase: rng.range(0, 6.28), kind: 'spirit', scale: 1 });
  }
  void entry.angle;

  ctx.restore();
  return torches;
}

/** The Bastion's gatehouse — warm stone, slate towers and a lit arch. Returns its torches. */
export function drawBastionGate(
  ctx: CanvasRenderingContext2D,
  exit: { x: number; y: number; angle: number },
  pal: BiomePalette,
  rng: Rng,
  accent: string,
): Torch[] {
  const torches: Torch[] = [];
  const x = Math.min(ctx.canvas.width, exit.x);
  const y = exit.y;
  ctx.save();
  ctx.translate(x, y);

  // Warm hope-light pooling in front of the gate.
  softBlob(ctx, -28, 0, 110, 96, pal.warm, 0.34);
  softBlob(ctx, -20, 0, 56, 48, '#ffd79a', 0.34);
  // Dark grounding shadow behind / below the walls.
  softBlob(ctx, 8, 14, 98, 92, pal.vignette, 0.66);

  // Curtain wall body behind the arch.
  const wallGrad = linearGrad(ctx, -20, -62, 26, 62, [
    [0, pal.wallHi],
    [0.35, pal.wallMid],
    [1, pal.wallDark],
  ]);
  ctx.fillStyle = pal.wallDark;
  ctx.beginPath();
  rr(ctx, -34, -68, 86, 136, 9);
  ctx.fill();
  // side wings (between arch and towers)
  ctx.fillStyle = wallGrad;
  for (const sy of [-1, 1]) {
    ctx.beginPath();
    rr(ctx, -36, sy === -1 ? -68 : 34, 30, 34, 5);
    ctx.fill();
    // joint lines
    ctx.strokeStyle = alpha(pal.roadDeep, 0.45);
    ctx.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(-34, (sy === -1 ? -68 : 34) + 9 + k * 9);
      ctx.lineTo(-8, (sy === -1 ? -68 : 34) + 9 + k * 9);
      ctx.stroke();
    }
    ctx.strokeStyle = alpha(pal.roadDeep, 0.5);
    ctx.beginPath();
    ctx.moveTo(-23, sy === -1 ? -68 : 34);
    ctx.lineTo(-23, sy === -1 ? -34 : 68);
    ctx.stroke();
  }

  // Arch opening with warm interior.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-36, 30);
  ctx.lineTo(-36, -17);
  ctx.quadraticCurveTo(-36, -33, -21, -33);
  ctx.lineTo(-8, -33);
  ctx.quadraticCurveTo(4, -33, 4, -17);
  ctx.lineTo(4, 30);
  ctx.closePath();
  const inside = ctx.createRadialGradient(-12, 2, 2, -14, 0, 42);
  inside.addColorStop(0, '#fff0c0');
  inside.addColorStop(0.24, '#ffd07e');
  inside.addColorStop(0.52, '#d6843c');
  inside.addColorStop(0.78, '#74381c');
  inside.addColorStop(1, '#1d0e0b');
  ctx.fillStyle = inside;
  ctx.fill();
  // portcullis bars
  ctx.strokeStyle = 'rgba(30,16,10,0.82)';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 6; i++) {
    const bx = -32 + i * 6.4;
    ctx.beginPath();
    ctx.moveTo(bx, -30 + Math.abs(i - 2.5) * 2.6);
    ctx.lineTo(bx, 31);
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-36, 4);
  ctx.lineTo(4, 4);
  ctx.moveTo(-36, -13);
  ctx.lineTo(4, -13);
  ctx.stroke();
  // light spilling out along the ground
  softBlob(ctx, -22, 0, 38, 28, '#ffd89b', 0.5);
  ctx.restore();

  // Arch frame — carved voussoirs.
  ctx.save();
  ctx.strokeStyle = pal.wallHi;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-35, 30);
  ctx.lineTo(-35, -16);
  ctx.quadraticCurveTo(-35, -37, -13, -37);
  ctx.lineTo(-8, -37);
  ctx.quadraticCurveTo(8, -37, 8, -16);
  ctx.lineTo(8, 30);
  ctx.stroke();
  ctx.strokeStyle = alpha(pal.roadDeep, 0.6);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-39, 30);
  ctx.lineTo(-39, -16);
  ctx.quadraticCurveTo(-39, -41, -13, -41);
  ctx.lineTo(-8, -41);
  ctx.quadraticCurveTo(12, -41, 12, -16);
  ctx.lineTo(12, 30);
  ctx.stroke();
  // accent inlay line
  ctx.strokeStyle = alpha(accent, 0.75);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-33, 28);
  ctx.lineTo(-33, -16);
  ctx.quadraticCurveTo(-33, -35, -13, -35);
  ctx.lineTo(-8, -35);
  ctx.quadraticCurveTo(6, -35, 6, -16);
  ctx.lineTo(6, 28);
  ctx.stroke();
  ctx.restore();

  // Roof of the inner keep: a snow-laden slate hip roof.
  ctx.save();
  ctx.translate(22, 0);
  const roofTop = [
    -22,
    -34,
    -2,
    -8,
    42,
    -8,
    38,
    -34,
  ];
  fillPoly(ctx, roofTop, linearGrad(ctx, -20, -34, 30, 0, [
    [0, '#5c7890'],
    [0.5, '#3a516a'],
    [1, '#22364c'],
  ]));
  const roofBot = [
    -22,
    34,
    -2,
    8,
    42,
    8,
    38,
    34,
  ];
  fillPoly(ctx, roofBot, linearGrad(ctx, -20, 8, 30, 34, [
    [0, '#2c4259'],
    [1, '#14212f'],
  ]));
  // ridge & shingles
  ctx.strokeStyle = alpha('#c7dcec', 0.75);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.lineTo(42, 0);
  ctx.stroke();
  ctx.strokeStyle = alpha('#0a1420', 0.45);
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const yy = i * 6.6;
    ctx.beginPath();
    ctx.moveTo(-20 + i * 3.6, -yy);
    ctx.lineTo(39 - i * 0.8, -yy);
    ctx.moveTo(-20 + i * 3.6, yy);
    ctx.lineTo(39 - i * 0.8, yy);
    ctx.stroke();
  }
  // snow resting on the roof
  softBlob(ctx, -4, -21, 22, 10, pal.snowHi, 0.86, -0.08);
  softBlob(ctx, 14, -20, 22, 9, pal.snowHi, 0.8);
  softBlob(ctx, 26, 22, 20, 8, pal.snowLight, 0.62);
  softBlob(ctx, -2, 24, 14, 6, pal.snowLight, 0.55);
  // gold finials at ridge ends
  for (const fx of [-2, 42]) {
    fillEllipse(ctx, fx, 0, 4.2, 4.2, '#6b4a1c');
    fillEllipse(ctx, fx - 0.6, -0.8, 3.2, 3.2, '#ffd98a');
    fillEllipse(ctx, fx - 1.1, -1.4, 1.4, 1.4, '#fff6da');
    sparkle(ctx, fx, 0, 9, 0, 0.22);
    ctx.fillStyle = alpha('#ffe6ae', 0.8);
    ctx.fill();
  }
  // bastion sigil inlaid on the ridge
  ctx.save();
  ctx.translate(20, 0);
  ctx.strokeStyle = alpha('#ffe3a8', 0.92);
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
    ctx.lineTo(-Math.cos(a) * 8, -Math.sin(a) * 8);
    ctx.stroke();
  }
  softBlob(ctx, 0, 0, 16, 12, '#ffd98a', 0.34);
  ctx.restore();
  ctx.restore();

  // Flanking round towers with conical slate roofs.
  for (const sy of [-1, 1]) {
    ctx.save();
    ctx.translate(-12, sy * 58);
    softBlob(ctx, 5, 8, 32, 26, pal.vignette, 0.62);
    // stone drum
    const drum = ctx.createRadialGradient(-7, -8, 2, 0, 0, 26);
    drum.addColorStop(0, pal.wallHi);
    drum.addColorStop(0.45, pal.wallMid);
    drum.addColorStop(1, pal.wallDark);
    ctx.fillStyle = drum;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = alpha(pal.roadDeep, 0.8);
    ctx.lineWidth = 2;
    ctx.stroke();
    // crenel ring
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      const mx = Math.cos(a) * 22;
      const my = Math.sin(a) * 22;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = i % 2 === 0 ? pal.wallHi : pal.wallMid;
      ctx.beginPath();
      rr(ctx, -3.4, -3, 6.8, 6, 1.4);
      ctx.fill();
      ctx.strokeStyle = alpha(pal.roadDeep, 0.6);
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }
    // conical roof seen from above
    const roof = ctx.createRadialGradient(-6, -7, 1, 0, 0, 18);
    roof.addColorStop(0, '#7b99b4');
    roof.addColorStop(0.42, '#3e5872');
    roof.addColorStop(1, '#16273a');
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.arc(0, 0, 17.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = alpha('#cfe4f4', 0.55);
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // shingle ribs
    ctx.strokeStyle = alpha('#0b1622', 0.5);
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
      ctx.lineTo(Math.cos(a) * 16.5, Math.sin(a) * 16.5);
      ctx.stroke();
    }
    // snow cap + rim light
    softBlob(ctx, -5, -6, 9, 6, pal.snowHi, 0.9, -0.5);
    softBlob(ctx, 4, 7, 8, 4, pal.snowLight, 0.45, 0.4);
    // gold finial
    fillEllipse(ctx, 0, 0, 4.6, 4.6, '#7a551f');
    fillEllipse(ctx, -0.7, -0.9, 3.3, 3.3, '#ffd98a');
    fillEllipse(ctx, -1.2, -1.5, 1.4, 1.4, '#fff7dd');
    sparkle(ctx, 0, 0, 10, 0, 0.2);
    ctx.fillStyle = alpha('#ffe4a8', 0.85);
    ctx.fill();
    ctx.restore();

    // hanging streamer banner on the wall beside the arch
    ctx.save();
    ctx.translate(-32, sy * 24);
    ctx.strokeStyle = '#3a2b20';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(0, 2);
    ctx.stroke();
    const cloth = sy < 0 ? [0, 0, 13, 1, 13, 17, 8, 13, 4, 18, 0, 14] : [0, 0, 13, -1, 13, -17, 8, -13, 4, -18, 0, -14];
    fillPoly(ctx, cloth, linearGrad(ctx, 0, 0, 12, sy * 16, [
      [0, '#b64b3f'],
      [0.55, '#8d2f31'],
      [1, '#4c1a22'],
    ]));
    ctx.strokeStyle = alpha('#ffd98a', 0.8);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(2, sy * 4);
    ctx.lineTo(10, sy * 4.5);
    ctx.moveTo(2, sy * 9);
    ctx.lineTo(9, sy * 9.5);
    ctx.stroke();
    ctx.restore();
  }

  // Snow drifts piled against the walls.
  softBlob(ctx, -34, -54, 26, 12, pal.snowHi, 0.8);
  softBlob(ctx, -34, 54, 26, 12, pal.snowHi, 0.8);
  softBlob(ctx, -38, -34, 16, 9, pal.snowLight, 0.7);
  softBlob(ctx, -38, 34, 16, 9, pal.snowLight, 0.7);
  // icicles under the eaves
  for (const sy of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const ix = -18 + i * 7;
      fillPoly(ctx, [ix - 2, sy * 34, ix + 2, sy * 34, ix, sy * (34 + 6 + i * 2)], alpha('#cfeaf8', 0.85));
    }
  }

  // Warm gate braziers flanking the arch on the ground.
  for (const sy of [-1, 1]) {
    ctx.save();
    ctx.translate(-40, sy * 40);
    fillEllipse(ctx, 2, 4, 10, 5, alpha(pal.vignette, 0.6));
    fillEllipse(ctx, 0, 3, 10, 5, pal.snowLight);
    // stone pedestal
    ctx.fillStyle = pal.rockDark;
    ctx.beginPath();
    rr(ctx, -5, -6, 10, 10, 2);
    ctx.fill();
    ctx.fillStyle = pal.rockMid;
    ctx.beginPath();
    rr(ctx, -5, -7, 10, 4, 2);
    ctx.fill();
    // iron bowl
    fillPoly(ctx, [-9, -14, 9, -14, 6, -6, -6, -6], '#2a2622');
    fillPoly(ctx, [-9, -14, 9, -14, 8, -11.6, -8, -11.6], '#6a6058');
    fillEllipse(ctx, 0, -13.6, 6.4, 2.6, '#ffb45e');
    fillEllipse(ctx, -0.8, -14.2, 3.2, 1.4, '#fff1c4');
    ctx.restore();
    torches.push({ x: x - 40, y: y + sy * 40 - 18, phase: rng.range(0, 6.28), kind: 'gate', scale: 1.25 });
  }

  ctx.restore();
  return torches;
}

/* ------------------------------------------------------------------ */
/* Static brazier posts (path-side)                                    */
/* ------------------------------------------------------------------ */

export function paintBrazierPost(ctx: CanvasRenderingContext2D, torch: Torch, pal: BiomePalette): void {
  // Torch.x/y is the flame centre; the bowl sits ~28px below it (scaled).
  const s = torch.scale;
  const bx = torch.x;
  const by = torch.y + 28 * s;
  ctx.save();
  ctx.translate(bx, by);
  ctx.scale(s, s);
  fillEllipse(ctx, 2.5, 3, 11, 5.5, alpha(pal.vignette, 0.6));
  fillEllipse(ctx, 0, 2.4, 10, 5, pal.snowLight);
  fillEllipse(ctx, -2, 1.2, 7, 3.2, pal.snowHi);
  // stone plinth
  ctx.fillStyle = pal.rockDark;
  ctx.beginPath();
  rr(ctx, -5.5, -3, 11, 8, 2.2);
  ctx.fill();
  ctx.fillStyle = pal.rockMid;
  ctx.beginPath();
  rr(ctx, -5.5, -4, 11, 4, 2);
  ctx.fill();
  // iron pole
  ctx.fillStyle = '#1b1d22';
  ctx.beginPath();
  rr(ctx, -1.7, -16, 3.4, 14, 1.6);
  ctx.fill();
  ctx.fillStyle = '#555b66';
  ctx.beginPath();
  rr(ctx, -1.7, -16, 1.2, 14, 0.8);
  ctx.fill();
  // bowl
  fillPoly(ctx, [-8.5, -24, 8.5, -24, 5.6, -15.6, -5.6, -15.6], linearGrad(ctx, -8, -24, 8, -16, [
    [0, '#5c5a58'],
    [0.5, '#2f2d2c'],
    [1, '#141416'],
  ]));
  fillPoly(ctx, [-8.5, -24, 8.5, -24, 7.6, -21.4, -7.6, -21.4], '#8b7b68');
  fillEllipse(ctx, 0, -23.6, 6.6, 2.4, '#e07a2e');
  fillEllipse(ctx, -0.8, -24.1, 3.4, 1.2, '#ffe7a8');
  // little iron horns on the rim
  ctx.strokeStyle = '#2a2624';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-8, -23);
  ctx.lineTo(-11, -27);
  ctx.moveTo(8, -23);
  ctx.lineTo(11, -27);
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Main decor pass                                                     */
/* ------------------------------------------------------------------ */

export interface DecorResult {
  torches: Torch[];
}

export function paintDecor(
  ctx: CanvasRenderingContext2D,
  map: MapDef,
  pal: BiomePalette,
  rng: Rng,
  accent: string,
  entry: { x: number; y: number; angle: number },
  exit: { x: number; y: number; angle: number },
): DecorResult {
  const cs = map.cell;
  drawScatter(ctx, map, rng, pal);
  drawForestEdgeSnow(ctx, map, rng, pal);

  // Row-major so lower objects naturally overlap those above them.
  for (let cy = 0; cy < map.rows; cy++) {
    for (let cx = 0; cx < map.cols; cx++) {
      const ch = map.terrain[cy][cx];
      const px = (cx + 0.5) * cs;
      const py = (cy + 0.5) * cs;
      const cellRng = new Rng((rng.next() * 0x7fffffff) | 0);
      if (ch === 'F') drawForestCell(ctx, px, py, cellRng, pal, cs);
      else if (ch === 'R') drawRockCell(ctx, px, py, cellRng, pal, cs, accent);
      else if (ch === '#') drawRuinCell(ctx, px, py, cellRng, pal, cs, accent);
    }
  }

  const torches: Torch[] = [];
  torches.push(...drawEntryGate(ctx, entry, pal, rng));
  torches.push(...drawBastionGate(ctx, exit, pal, rng, accent));
  return { torches };
}

export { clamp, speck, sparkle };
