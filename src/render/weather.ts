/**
 * Ambient atmosphere: aurora curtains, drifting fog, torch flames & glows,
 * ice glints, spirit wisps and the falling snow. Driven by the renderer clock.
 */
import type { Biome } from '../game/types';
import type { BiomePalette } from './palette';
import { alpha } from './palette';
import { TAU } from './geom';
import { auroraSheet, fogSheet, glowSprite, snowSprite } from './sprites';
import type { StaticMap } from './mapArt';
import type { FxSystem } from './fx';
import { rngFor } from './rng';

const W = 1536;
const H = 864;

/* ------------------------------------------------------------------ */
/* Snow                                                                */
/* ------------------------------------------------------------------ */

interface Flake {
  x: number;
  y: number;
  size: number;
  speed: number;
  drift: number;
  sway: number;
  phase: number;
  alpha: number;
}

export class Weather {
  private flakes: Flake[] = [];
  private seed = 7;
  private reduced = false;
  private time = 0;

  constructor(seed = 7) {
    this.reset(seed, false);
  }

  reset(seed: number, reduced: boolean): void {
    this.seed = seed;
    this.reduced = reduced;
    const rng = rngFor('weather', seed);
    const count = reduced ? 34 : 96;
    this.flakes = [];
    for (let i = 0; i < count; i++) {
      const depth = rng.next();
      this.flakes.push({
        x: rng.range(-40, W + 40),
        y: rng.range(-20, H + 20),
        size: depth < 0.72 ? rng.range(1.8, 3.4) : rng.range(3.6, 6.4),
        speed: depth < 0.72 ? rng.range(20, 44) : rng.range(46, 82),
        drift: depth < 0.72 ? rng.range(-18, -8) : rng.range(-34, -16),
        sway: rng.range(6, 22),
        phase: rng.range(0, TAU),
        alpha: depth < 0.72 ? rng.range(0.32, 0.72) : rng.range(0.2, 0.42),
      });
    }
  }

  setReduced(reduced: boolean): void {
    if (reduced !== this.reduced) this.reset(this.seed, reduced);
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    for (const f of this.flakes) {
      f.y += f.speed * dt;
      f.x += (f.drift + Math.sin(t * 0.9 + f.phase) * f.sway) * dt;
      if (f.y > H + 16) {
        f.y = -16;
        f.x = Math.random() * (W + 80) - 20;
      }
      if (f.x < -30) f.x += W + 60;
      if (f.x > W + 30) f.x -= W + 60;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const sprite = snowSprite();
    ctx.save();
    for (const f of this.flakes) {
      const flick = 0.82 + 0.18 * Math.sin(this.time * 1.7 + f.phase);
      ctx.globalAlpha = f.alpha * flick;
      ctx.drawImage(sprite, f.x - f.size, f.y - f.size, f.size * 2, f.size * 2);
    }
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ */
/* Aurora & fog                                                        */
/* ------------------------------------------------------------------ */

export function drawAurora(ctx: CanvasRenderingContext2D, biome: Biome, pal: BiomePalette, time: number, reduced: boolean): void {
  const sheet = auroraSheet(biome);
  const sx = 420 + Math.sin(time * (reduced ? 0.01 : 0.045)) * 260;
  const a = pal.auroraAlpha * (0.86 + 0.14 * Math.sin(time * 0.23));
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = a;
  ctx.drawImage(sheet, sx, 0, 1024, 300, -24, -36, 1584, 470);
  ctx.restore();
}

export function drawFog(ctx: CanvasRenderingContext2D, biome: Biome, pal: BiomePalette, time: number, reduced: boolean): void {
  const sheet = fogSheet(biome);
  const speed = reduced ? 2 : 7;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  // high mist band
  let off = -((time * speed) % 1024);
  ctx.globalAlpha = 0.55;
  ctx.drawImage(sheet, off, 250, 1024, 230);
  ctx.drawImage(sheet, off + 1024, 250, 1024, 230);
  // low creeping bank, slower and dimmer
  off = -((time * speed * 0.55 + 380) % 1024);
  ctx.globalAlpha = 0.38;
  ctx.drawImage(sheet, off, 560, 1024, 250);
  ctx.drawImage(sheet, off + 1024, 560, 1024, 250);
  ctx.restore();
  void pal;
}

/* ------------------------------------------------------------------ */
/* Torches                                                             */
/* ------------------------------------------------------------------ */

function drawFlame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  time: number,
  phase: number,
  outer: string,
  mid: string,
  core: string,
  reduced: boolean,
): void {
  const fl = reduced ? 0.95 : 0.84 + 0.16 * Math.sin(time * 11 + phase) + 0.07 * Math.sin(time * 19.3 + phase * 2.1);
  const sway = reduced ? 0 : Math.sin(time * 6.2 + phase) * 2.6 * s;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const baseY = y + 5 * s;
  const tipY = y - 14 * s * fl;
  // outer flame
  ctx.fillStyle = alpha(outer, 0.72);
  ctx.beginPath();
  ctx.moveTo(x - 4.6 * s, baseY);
  ctx.quadraticCurveTo(x - 7.2 * s, y - 2 * s, x + sway * 0.5, tipY);
  ctx.quadraticCurveTo(x + 7 * s, y - 2 * s, x + 4.6 * s, baseY);
  ctx.quadraticCurveTo(x, baseY + 3.4 * s, x - 4.6 * s, baseY);
  ctx.fill();
  // mid flame
  ctx.fillStyle = alpha(mid, 0.86);
  ctx.beginPath();
  ctx.moveTo(x - 2.8 * s, baseY - 0.6 * s);
  ctx.quadraticCurveTo(x - 4.2 * s, y - 2 * s, x + sway * 0.36, y - 9.4 * s * fl);
  ctx.quadraticCurveTo(x + 4.2 * s, y - 2 * s, x + 2.8 * s, baseY - 0.6 * s);
  ctx.quadraticCurveTo(x, baseY + 1.6 * s, x - 2.8 * s, baseY - 0.6 * s);
  ctx.fill();
  // core
  ctx.fillStyle = alpha(core, 0.96);
  ctx.beginPath();
  ctx.ellipse(x, y + 0.4 * s, 1.7 * s, 3.4 * s * fl, 0, 0, TAU);
  ctx.fill();
  // sparks rising
  if (!reduced) {
    for (let i = 0; i < 3; i++) {
      const t = (time * (0.6 + i * 0.17) + phase + i * 0.4) % 1;
      const px = x + Math.sin(time * 3 + phase + i * 2.1) * 6 * s + (i - 1) * 2.4 * s;
      const py = y - 8 * s - t * 26 * s;
      ctx.fillStyle = alpha(i === 0 ? core : mid, (1 - t) * 0.85);
      ctx.beginPath();
      ctx.arc(px, py, (1 - t * 0.6) * 1.25 * s, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawTorchLights(
  ctx: CanvasRenderingContext2D,
  world: StaticMap,
  pal: BiomePalette,
  time: number,
  fx: FxSystem,
  reduced: boolean,
  dt: number,
): void {
  const torches = world.layout.torches;
  // big warm pool at the bastion gate + cold bloom at the breach
  const entry = world.layout.entry;
  const exit = world.layout.exit;
  const pulse = 0.86 + 0.14 * Math.sin(time * 1.4);
  drawGlowAt(ctx, pal.spirit, entry.x + 28, entry.y, 150 * pulse, 0.36);
  drawGlowAt(ctx, pal.warm, exit.x - 30, exit.y, 210 * pulse, 0.42);
  drawGlowAt(ctx, '#ffd79a', exit.x - 44, exit.y, 90, 0.36);

  for (const t of torches) {
    const flick = reduced ? 0.9 : 0.74 + 0.18 * Math.sin(time * 8.3 + t.phase) + 0.08 * Math.sin(time * 17.7 + t.phase * 2.3);
    const spirit = t.kind === 'spirit';
    const color = spirit ? pal.spirit : pal.warm;
    const size = (t.kind === 'gate' ? 118 : spirit ? 96 : 84) * t.scale;
    drawGlowAt(ctx, color, t.x, t.y, size * (0.88 + 0.12 * flick), (spirit ? 0.5 : 0.62) * flick);
    if (spirit) {
      drawFlame(ctx, t.x, t.y, t.scale * 0.95, time, t.phase, '#4fc8e8', '#9fe8ff', '#f2feff', reduced);
    } else if (t.kind === 'lantern') {
      drawFlame(ctx, t.x, t.y, t.scale * 0.62, time, t.phase, '#ff9a4a', '#ffc978', '#fff3cf', reduced);
    } else {
      drawFlame(ctx, t.x, t.y, t.scale, time, t.phase, '#ff8a3c', '#ffb45e', '#fff0bc', reduced);
    }
    // emit drifting embers
    if (!reduced && fx) {
      const chance = t.kind === 'gate' ? 6.5 : t.kind === 'spirit' ? 2.4 : 2.2;
      if (Math.random() < chance * dt) fx.ambientEmber(t.x, t.y - 6, spirit ? '#9fe8ff' : pal.warm);
    }
  }
}

function drawGlowAt(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, size: number, opacity: number): void {
  const sprite = glowSprite(color);
  const prevOp = ctx.globalCompositeOperation;
  const prevA = ctx.globalAlpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = prevA * opacity;
  ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
  ctx.globalAlpha = prevA;
  ctx.globalCompositeOperation = prevOp;
}

/* ------------------------------------------------------------------ */
/* Glints & wisps                                                      */
/* ------------------------------------------------------------------ */

export function drawIceGlints(ctx: CanvasRenderingContext2D, world: StaticMap, time: number, reduced: boolean): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const g of world.layout.glints) {
    const p = Math.pow(Math.max(0, Math.sin(time * (reduced ? 0.3 : 0.7) + g.phase)), 9);
    if (p < 0.03) continue;
    const s = g.size * (0.5 + p);
    ctx.strokeStyle = alpha('#e6fbff', 0.85 * p);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(g.x - s, g.y);
    ctx.lineTo(g.x + s, g.y);
    ctx.moveTo(g.x, g.y - s);
    ctx.lineTo(g.x, g.y + s);
    ctx.stroke();
    ctx.fillStyle = alpha('#ffffff', 0.9 * p);
    ctx.beginPath();
    ctx.arc(g.x, g.y, 1.6, 0, TAU);
    ctx.fill();
    const gs = glowSprite('#bff4ff');
    ctx.globalAlpha = 0.55 * p;
    ctx.drawImage(gs, g.x - s * 2, g.y - s * 2, s * 4, s * 4);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

export function drawWisps(ctx: CanvasRenderingContext2D, world: StaticMap, pal: BiomePalette, time: number, reduced: boolean): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const gs = glowSprite(pal.spirit);
  const sp = snowSprite();
  for (const w of world.layout.wisps) {
    const a = time * (reduced ? 0.3 : w.speed) + w.phase;
    const x = w.x + Math.cos(a) * w.radius * 1.5 + Math.sin(a * 2.3) * 5;
    const y = w.y + Math.sin(a * 1.27) * w.radius * 0.72 + Math.cos(time * 0.9 + w.phase) * 3;
    const tw = 0.55 + 0.45 * Math.sin(time * 2.1 + w.phase * 3);
    ctx.globalAlpha = 0.62 * tw;
    ctx.drawImage(gs, x - 26, y - 26, 52, 52);
    ctx.globalAlpha = 0.95;
    ctx.drawImage(sp, x - 4, y - 4, 8, 8);
  }
  ctx.restore();
}
