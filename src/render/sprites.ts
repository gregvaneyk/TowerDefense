/**
 * Pre-rendered sprite sheets for light, fog, aurora, grain and vignette.
 * Everything here is generated once at runtime (no image files) and cached.
 */
import type { Biome } from '../game/types';
import { makeCanvas, TAU } from './geom';
import { alpha, BIOMES, hexToRgb } from './palette';
import { rngFor } from './rng';

const glowCache = new Map<string, HTMLCanvasElement>();

/**
 * Soft radial glow sprite. `core` adds a white-hot centre; `tight` controls
 * how quickly the light falls off. Drawn with `globalCompositeOperation='lighter'`.
 */
export function glowSprite(color: string, core = '', tight = 1): HTMLCanvasElement {
  const key = `${color}|${core}|${tight}`;
  const hit = glowCache.get(key);
  if (hit) return hit;
  const size = 128;
  const { canvas, ctx } = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, alpha(core || color, 0.95));
  g.addColorStop(0.16 * tight, alpha(color, 0.62));
  g.addColorStop(0.42 * tight, alpha(color, 0.24));
  g.addColorStop(0.72 * tight, alpha(color, 0.06));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  glowCache.set(key, canvas);
  return canvas;
}

/** Draw a cached glow sprite centred at (x, y) with a world-space diameter. */
export function drawGlow(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  diameter: number,
  opacity = 1,
  core = '',
  tight = 1,
): void {
  const sprite = glowSprite(color, core, tight);
  const prevA = ctx.globalAlpha;
  const prevOp = ctx.globalCompositeOperation;
  ctx.globalAlpha = prevA * opacity;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(sprite, x - diameter / 2, y - diameter / 2, diameter, diameter);
  ctx.globalAlpha = prevA;
  ctx.globalCompositeOperation = prevOp;
}

const dotCache = new Map<string, HTMLCanvasElement>();

/** Soft round particle sprite in a given colour. */
export function dotSprite(color: string): HTMLCanvasElement {
  const hit = dotCache.get(color);
  if (hit) return hit;
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, alpha(color, 1));
  g.addColorStop(0.35, alpha(color, 0.85));
  g.addColorStop(0.7, alpha(color, 0.28));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  dotCache.set(color, canvas);
  return canvas;
}

let snowSpriteCache: HTMLCanvasElement | null = null;

/** Soft white dot used for snow, mist and light dust. */
export function snowSprite(): HTMLCanvasElement {
  if (snowSpriteCache) return snowSpriteCache;
  const size = 32;
  const { canvas, ctx } = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.3, 'rgba(236,248,255,0.75)');
  g.addColorStop(0.65, 'rgba(200,228,250,0.22)');
  g.addColorStop(1, 'rgba(190,220,250,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  snowSpriteCache = canvas;
  return canvas;
}

/* ------------------------------------------------------------------ */
/* Film grain tile                                                     */
/* ------------------------------------------------------------------ */

const noiseCache = new Map<number, HTMLCanvasElement>();

export function noiseTile(seed: number, size = 160): HTMLCanvasElement {
  const key = seed;
  const hit = noiseCache.get(key);
  if (hit) return hit;
  const { canvas, ctx } = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const rng = rngFor('noise', seed);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    // Two octaves of value noise: fine grain + slightly clumped patchiness.
    const fine = rng.next();
    const coarse = rng.next();
    const v = 128 + (fine - 0.5) * 120 + (coarse - 0.5) * 50;
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // Soften the tile edges by wrapping a few low-alpha copies so it tiles.
  ctx.globalAlpha = 0.5;
  ctx.drawImage(canvas, 0, 0);
  noiseCache.set(key, canvas);
  return canvas;
}

/** Overlay subtle grain over a rect using an 'overlay' composite pass. */
export function applyGrain(ctx: CanvasRenderingContext2D, seed: number, w: number, h: number, strength: number): void {
  const tile = noiseTile(seed);
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Aurora, fog and vignette sheets                                     */
/* ------------------------------------------------------------------ */

const auroraCache = new Map<Biome, HTMLCanvasElement>();

/**
 * A wide aurora curtain sheet (2048×320) drawn with additive blending and
 * scrolled slowly across the top of the battlefield.
 */
export function auroraSheet(biome: Biome): HTMLCanvasElement {
  const hit = auroraCache.get(biome);
  if (hit) return hit;
  const W = 2048;
  const H = 320;
  const pal = BIOMES[biome];
  const { canvas, ctx } = makeCanvas(W, H);
  const rng = rngFor('aurora', biome);
  const [c1, c2, c3] = pal.aurora;
  ctx.globalCompositeOperation = 'lighter';

  const ribbons = 6;
  for (let r = 0; r < ribbons; r++) {
    const baseY = 62 + rng.range(0, 96);
    const amp = rng.range(16, 40);
    const amp2 = rng.range(5, 14);
    const freq = rng.range(0.0022, 0.0042);
    const freq2 = rng.range(0.008, 0.013);
    const phase = rng.range(0, TAU);
    const phase2 = rng.range(0, TAU);
    const colA = r === 0 ? c1 : r === 1 ? c2 : rng.pick([c1, c2, c3]);
    const colB = rng.pick([c1, c2, c3]);
    const yAt = (x: number) => baseY + Math.sin(x * freq + phase) * amp + Math.sin(x * freq2 + phase2) * amp2;

    // Wide blurred curtain body
    ctx.save();
    if ('filter' in ctx) (ctx as CanvasRenderingContext2D).filter = 'blur(14px)';
    const body = ctx.createLinearGradient(0, 0, W, 0);
    body.addColorStop(0, alpha(colA, 0.0));
    body.addColorStop(0.2, alpha(colA, 0.55));
    body.addColorStop(0.5, alpha(colB, 0.7));
    body.addColorStop(0.8, alpha(colA, 0.5));
    body.addColorStop(1, alpha(colA, 0));
    ctx.strokeStyle = body;
    ctx.lineCap = 'round';
    ctx.lineWidth = rng.range(46, 84);
    ctx.globalAlpha = rng.range(0.08, 0.16);
    ctx.beginPath();
    for (let x = -40; x <= W + 40; x += 16) {
      const y = yAt(x);
      if (x === -40) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // Vertical curtain rays hanging from the ribbon
    const rayGrad = ctx.createLinearGradient(0, baseY - 10, 0, baseY + 190);
    rayGrad.addColorStop(0, alpha(colA, 0.5));
    rayGrad.addColorStop(0.35, alpha(colB, 0.24));
    rayGrad.addColorStop(1, alpha(colA, 0));
    ctx.save();
    if ('filter' in ctx) ctx.filter = 'blur(9px)';
    ctx.strokeStyle = rayGrad;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 1;
    for (let i = 0; i < 16; i++) {
      const x = rng.range(0, W);
      const y = yAt(x) + rng.range(-6, 10);
      const len = rng.range(70, 185);
      const lean = rng.range(-22, 22);
      ctx.lineWidth = rng.range(8, 26);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + lean * 0.4, y + len * 0.55, x + lean, y + len);
      ctx.stroke();
    }
    ctx.restore();

    // Bright filament
    ctx.save();
    if ('filter' in ctx) ctx.filter = 'blur(2px)';
    ctx.strokeStyle = alpha(colA, 0.8);
    ctx.lineWidth = rng.range(2.2, 4.5);
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    for (let x = -20; x <= W + 20; x += 12) {
      const y = yAt(x) - 4;
      if (x === -20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.filter = 'none';
  auroraCache.set(biome, canvas);
  return canvas;
}

const fogCache = new Map<Biome, HTMLCanvasElement>();

/** Long, soft drifting fog bank (1024×220). */
export function fogSheet(biome: Biome): HTMLCanvasElement {
  const hit = fogCache.get(biome);
  if (hit) return hit;
  const W = 1024;
  const H = 220;
  const pal = BIOMES[biome];
  const { canvas, ctx } = makeCanvas(W, H);
  const rng = rngFor('fog', biome);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const x = rng.range(40, W - 40);
    const y = H * 0.5 + rng.range(-40, 40);
    const rx = rng.range(90, 230);
    const ry = rng.range(26, 62);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, alpha(pal.fog, rng.range(0.07, 0.16)));
    g.addColorStop(0.55, alpha(pal.fog, 0.04));
    g.addColorStop(1, alpha(pal.fog, 0));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.translate(-x, -y);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rx, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
  fogCache.set(biome, canvas);
  return canvas;
}

const vignetteCache = new Map<Biome, HTMLCanvasElement>();

/** Cinematic vignette + cool top wash + warm bottom lift. Stretched to world. */
export function vignetteSheet(biome: Biome): HTMLCanvasElement {
  const hit = vignetteCache.get(biome);
  if (hit) return hit;
  const W = 512;
  const H = 288;
  const pal = BIOMES[biome];
  const { canvas, ctx } = makeCanvas(W, H);
  // Edge darkening: radial from centre, transparent until ~52% then deepens.
  const g = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.36, W / 2, H * 0.5, W * 0.66);
  g.addColorStop(0, alpha(pal.vignette, 0));
  g.addColorStop(0.55, alpha(pal.vignette, 0.08));
  g.addColorStop(0.82, alpha(pal.vignette, 0.42));
  g.addColorStop(1, alpha(pal.vignette, 0.82));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Top cool wash (moonlight) — slightly brighter blue at the upper edge.
  const top = ctx.createLinearGradient(0, 0, 0, H * 0.36);
  top.addColorStop(0, alpha(pal.aurora[1], 0.12));
  top.addColorStop(1, alpha(pal.aurora[1], 0));
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, H * 0.4);
  // Bottom lift (deep shadow).
  const bot = ctx.createLinearGradient(0, H * 0.68, 0, H);
  bot.addColorStop(0, alpha(pal.vignette, 0));
  bot.addColorStop(1, alpha(pal.vignette, 0.5));
  ctx.fillStyle = bot;
  ctx.fillRect(0, H * 0.66, W, H * 0.34);
  vignetteCache.set(biome, canvas);
  return canvas;
}

/** Convert a hex colour to `[r,g,b]` for particles. Exported for convenience. */
export function rgb(hex: string): [number, number, number] {
  return hexToRgb(hex);
}
