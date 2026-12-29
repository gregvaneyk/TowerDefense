/**
 * Frostfall — original menu artwork (no external images, no third-party art).
 *
 * Every visual in this file is hand-authored SVG / CSS:
 *  - FrostSigil: the snowflake / compass ward of the citadel (brand mark)
 *  - CitadelScene: the moonlit northern citadel, aurora, ridgelines, snowfall
 *  - Snowfall: deterministic drifting snow
 *  - MapMiniature: a live miniature of each map built from MAPS terrain + getPathPreview
 *  - TowerGlyph / EnemyGlyph / AbilityGlyph: engraved glyphs used by the Field Manual
 *  - GradeSeal: the run's award medallion
 *
 * All motion is driven by CSS animations in `screens.css` and is disabled when the
 * nearest ancestor has `data-reduced-motion="true"` or the OS asks for reduced motion.
 */
import { useId, useMemo } from 'react';
import type { CSSProperties, ReactElement } from 'react';
import type { AbilityId, Biome, EnemyType, MapDef, TowerType } from '../game/types';
import { getPathPreview } from '../game/maps';

/* -------------------------------------------------------------------------- */
/* Deterministic helpers                                                       */
/* -------------------------------------------------------------------------- */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/* -------------------------------------------------------------------------- */
/* Brand sigil — snowflake upon a compass ward                                 */
/* -------------------------------------------------------------------------- */

export interface FrostSigilProps {
  size?: number;
  className?: string;
  /** Decorative by default; pass a label to expose it to assistive tech. */
  title?: string;
}

export function FrostSigil({ size = 64, className = '', title }: FrostSigilProps) {
  const raw = useId();
  const uid = `ffs${raw.replace(/[^a-zA-Z0-9]/g, '')}`;
  const labelled = Boolean(title);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      className={cx('ff-title-sigil', className)}
      role={labelled ? 'img' : undefined}
      aria-label={title}
      aria-hidden={labelled ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient id={`${uid}-g`} x1="0" y1="0" x2="96" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff4d8" />
          <stop offset="0.38" stopColor="#f4c978" />
          <stop offset="0.66" stopColor="#d8ecff" />
          <stop offset="1" stopColor="#72d5fb" />
        </linearGradient>
        <linearGradient id={`${uid}-f`} x1="0" y1="0" x2="0" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.6" stopColor="#bfeaff" />
          <stop offset="1" stopColor="#72d5fb" />
        </linearGradient>
        <radialGradient id={`${uid}-core`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#a5e8ff" stopOpacity="0.5" />
          <stop offset="1" stopColor="#72d5fb" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* soft core light */}
      <circle cx="48" cy="48" r="24" fill={`url(#${uid}-core)`} opacity="0.75" />

      {/* outer compass ring: broken arc segments with cardinal points */}
      <g stroke={`url(#${uid}-g)`} strokeLinecap="round">
        <circle cx="48" cy="48" r="43" strokeWidth="1.15" opacity="0.6" strokeDasharray="70 10 34 10 70 10 34 10" transform="rotate(-45 48 48)" />
        <circle cx="48" cy="48" r="37.5" strokeWidth="0.7" opacity="0.4" />
        {/* cardinal spear points */}
        {[0, 90, 180, 270].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 48 48)`}>
            <path d="M48 2.5 L51.4 9 L48 13.5 L44.6 9 Z" fill={`url(#${uid}-g)`} stroke="none" />
            <path d="M48 86.2 L49.8 90 L48 92 L46.2 90 Z" fill="#8fd6f4" opacity="0.7" stroke="none" />
          </g>
        ))}
        {/* intercardinal diamonds */}
        {[45, 135, 225, 315].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 48 48)`}>
            <path d="M48 10.5 L50.3 14.2 L48 18 L45.7 14.2 Z" fill="none" strokeWidth="1" opacity="0.75" />
          </g>
        ))}
      </g>

      {/* snowflake crystal: six long arms with barbs */}
      <g stroke={`url(#${uid}-f)`} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        {[0, 60, 120].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 48 48)`}>
            <path d="M48 15 L48 81" />
            <path d="M48 24 L41.5 17.5 M48 24 L54.5 17.5" strokeWidth="1.5" />
            <path d="M48 34 L40.5 26.5 M48 34 L55.5 26.5" strokeWidth="1.5" />
            <path d="M48 72 L41.5 78.5 M48 72 L54.5 78.5" strokeWidth="1.5" />
            <path d="M48 62 L40.5 69.5 M48 62 L55.5 69.5" strokeWidth="1.5" />
            <path d="M48 15 L45.2 12.2 L48 9.8 L50.8 12.2 Z" fill={`url(#${uid}-f)`} stroke="none" />
          </g>
        ))}
      </g>

      {/* heart of the ward */}
      <g transform="rotate(45 48 48)">
        <rect x="40.8" y="40.8" width="14.4" height="14.4" rx="1.4" fill="#08111e" stroke={`url(#${uid}-g)`} strokeWidth="1.4" />
        <rect x="45" y="45" width="6" height="6" transform="rotate(45 48 48)" fill={`url(#${uid}-g)`} />
      </g>
      <circle cx="48" cy="48" r="1.7" fill="#fff8e8" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Snowfall                                                                    */
/* -------------------------------------------------------------------------- */

export interface SnowfallProps {
  count?: number;
  seed?: number;
  className?: string;
  minSize?: number;
  maxSize?: number;
}

export function Snowfall({ count = 34, seed = 11, className = '', minSize = 1.4, maxSize = 4.6 }: SnowfallProps) {
  const flakes = useMemo(() => {
    const rng = mulberry32(seed);
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: +(rng() * 100).toFixed(2),
      top: +(rng() * 100).toFixed(2),
      size: +(minSize + rng() * (maxSize - minSize)).toFixed(2),
      duration: +(10 + rng() * 16).toFixed(2),
      delay: +(-rng() * 24).toFixed(2),
      drift: +(-46 + rng() * 92).toFixed(1),
      opacity: +(0.22 + rng() * 0.58).toFixed(2),
      blur: rng() > 0.82 ? 1.2 : 0,
      sway: +(rng() * 6 + 3).toFixed(1),
    }));
  }, [count, seed, minSize, maxSize]);

  return (
    <div className={cx('ff-title-snow', className)} aria-hidden="true">
      {flakes.map((f) => {
        const style = {
          left: `${f.left}%`,
          top: `${f.top}%`,
          width: `${f.size}px`,
          height: `${f.size}px`,
          opacity: f.opacity,
          animationDuration: `${f.duration}s`,
          animationDelay: `${f.delay}s`,
          filter: f.blur ? `blur(${f.blur}px)` : undefined,
          '--ff-flake-drift': `${f.drift}px`,
          '--ff-flake-sway': `${f.sway}s`,
        } as CSSProperties;
        return <span key={f.id} className="ff-title-flake" style={style} />;
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Citadel scene — the moonlit northern citadel                                */
/* -------------------------------------------------------------------------- */

export type SceneVariant = 'title' | 'campaign' | 'results';
export type SceneMood = 'default' | 'victory' | 'defeat' | 'endless';

export interface CitadelSceneProps {
  variant?: SceneVariant;
  mood?: SceneMood;
  reducedMotion?: boolean;
  className?: string;
}

interface Star {
  x: number;
  y: number;
  r: number;
  o: number;
  twinkle: boolean;
  dur: number;
  delay: number;
}

const AURORA_MAIN =
  'M -140 332 C 110 270 250 118 500 140 C 700 158 770 315 990 285 C 1190 258 1290 100 1740 150 L 1740 292 C 1440 235 1330 370 1100 420 C 860 472 760 320 560 330 C 380 340 200 455 -140 492 Z';
const AURORA_LOW =
  'M 560 424 C 740 332 930 372 1120 300 C 1280 240 1400 190 1740 245 L 1740 358 C 1440 312 1340 395 1190 448 C 1010 512 830 472 640 518 Z';
const AURORA_HIGH =
  'M -120 180 C 150 80 330 48 540 88 C 700 118 840 82 1000 30 L 1012 86 C 840 140 680 164 520 138 C 330 108 170 168 -120 254 Z';

const FAR_PEAKS: Array<[number, number]> = [
  [0, 604], [56, 550], [96, 568], [146, 514], [188, 462], [228, 498], [262, 482], [310, 520], [348, 500],
  [398, 452], [432, 428], [468, 470], [505, 452], [548, 496], [590, 478], [628, 444], [664, 464], [700, 512],
  [742, 486], [786, 520], [834, 490], [880, 532], [932, 502], [976, 534], [1028, 500], [1080, 540],
  [1132, 508], [1180, 540], [1236, 502], [1280, 534], [1322, 470], [1352, 452], [1382, 500], [1412, 486],
  [1450, 518], [1482, 456], [1508, 438], [1540, 486], [1580, 462], [1600, 480],
];

const FAR_CAPS: Array<[number, number, number, number]> = [
  [188, 462, 46, 40], [432, 428, 60, 52], [628, 444, 48, 40], [1322, 470, 38, 30], [1508, 438, 54, 46], [976, 534, 34, 26],
];

const MID_PEAKS: Array<[number, number]> = [
  [0, 706], [70, 654], [124, 678], [196, 608], [252, 640], [306, 606], [360, 650], [430, 596], [474, 566],
  [514, 612], [566, 636], [626, 600], [680, 642], [740, 612], [796, 660], [850, 632], [906, 672], [968, 640],
  [1020, 676], [1080, 650], [1140, 690], [1210, 660], [1270, 688], [1340, 646], [1410, 668], [1476, 614],
  [1520, 640], [1560, 620], [1600, 650],
];

const MID_CAPS: Array<[number, number, number, number]> = [
  [474, 566, 48, 40], [430, 596, 34, 28], [196, 608, 40, 32], [1476, 614, 46, 38], [1340, 646, 34, 26],
];

const FOREGROUND_PINES: Array<{ x: number; y: number; s: number; o?: number }> = [
  { x: 8, y: 908, s: 2.5 }, { x: 56, y: 894, s: 1.75 }, { x: 104, y: 904, s: 2.15 }, { x: 152, y: 888, s: 1.4 },
  { x: 198, y: 896, s: 1.6 }, { x: 248, y: 906, s: 1.15 }, { x: 292, y: 912, s: 0.9, o: 0.9 },
  { x: 1592, y: 908, s: 2.35 }, { x: 1544, y: 892, s: 1.8 }, { x: 1492, y: 904, s: 2.0 }, { x: 1440, y: 888, s: 1.35 },
  { x: 1394, y: 898, s: 1.55 }, { x: 1348, y: 908, s: 1.05 }, { x: 1306, y: 914, s: 0.82, o: 0.9 },
];

const EMBERS: Array<{ x: number; y: number; r: number; dx: number; dur: number; delay: number }> = [
  { x: 1120, y: 720, r: 2.2, dx: -12, dur: 5.2, delay: 0 },
  { x: 1144, y: 718, r: 1.7, dx: 10, dur: 6.1, delay: 1.4 },
  { x: 1133, y: 706, r: 2.6, dx: -4, dur: 4.6, delay: 2.2 },
  { x: 1094, y: 692, r: 1.8, dx: -16, dur: 5.6, delay: 0.8 },
  { x: 1174, y: 692, r: 1.9, dx: 14, dur: 5.9, delay: 2.8 },
  { x: 1072, y: 772, r: 1.6, dx: -18, dur: 6.4, delay: 0.4 },
  { x: 992, y: 802, r: 1.5, dx: 12, dur: 5.4, delay: 3.3 },
  { x: 1068, y: 760, r: 2.0, dx: -8, dur: 5.0, delay: 1.8 },
  { x: 912, y: 844, r: 1.5, dx: -10, dur: 5.8, delay: 2.5 },
  { x: 1148, y: 742, r: 1.4, dx: 8, dur: 6.6, delay: 3.9 },
  { x: 1108, y: 752, r: 1.6, dx: 6, dur: 6.0, delay: 4.3 },
];

function ridgePath(points: Array<[number, number]>, bottom = 900): string {
  let d = `M ${points[0][0]} ${bottom} L ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i++) d += ` L ${points[i][0]} ${points[i][1]}`;
  d += ` L ${points[points.length - 1][0]} ${bottom} Z`;
  return d;
}

/** Jagged snow crown for a mountain peak: apex at (x, y), spreading w wide and h down. */
function snowCap(x: number, y: number, w: number, h: number): string {
  const l = x - w;
  const r = x + w;
  const pts: Array<[number, number]> = [
    [x, y],
    [l, y + h],
    [x - w * 0.58, y + h * 0.7],
    [x - w * 0.4, y + h * 1.02],
    [x - w * 0.14, y + h * 0.62],
    [x + w * 0.02, y + h * 0.9],
    [x + w * 0.2, y + h * 0.66],
    [x + w * 0.4, y + h * 0.94],
    [x + w * 0.64, y + h * 0.56],
    [r, y + h * 0.88],
  ];
  return `M ${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L ')} Z`;
}

/** A row of crenellations (merlons) sitting on `baseY`. */
function merlonPath(x1: number, x2: number, baseY: number, w: number, gap: number, h: number): string {
  const n = Math.max(1, Math.floor((x2 - x1 + gap) / (w + gap)));
  const total = n * w + (n - 1) * gap;
  let start = x1 + Math.max(0, (x2 - x1 - total) / 2);
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = start + i * (w + gap);
    d += `M ${a} ${baseY} L ${a} ${baseY - h} L ${a + w} ${baseY - h} L ${a + w} ${baseY} Z `;
  }
  return d.trim();
}

/** Gothic lancet window outline. (x, y) is the top-left of the bounding box. */
function lancet(x: number, y: number, w: number, h: number): string {
  const r = w / 2;
  return `M ${x} ${y + h} L ${x} ${y + r} Q ${x} ${y - 1} ${x + r} ${y - 1} Q ${x + w} ${y - 1} ${x + w} ${y + r} L ${x + w} ${y + h} Z`;
}

/** A gothic roof with concave sides. Apex at `apex`, eaves spanning [x1, x2] at `baseY`. */
function gothicRoof(apexX: number, apexY: number, baseY: number, x1: number, x2: number, center: number): string {
  return `M ${x1} ${baseY} C ${center - (center - x1) * 0.36} ${baseY - (baseY - apexY) * 0.36} ${center - 10} ${apexY + 40} ${apexX} ${apexY} C ${center + 10} ${apexY + 40} ${center + (x2 - center) * 0.36} ${baseY - (baseY - apexY) * 0.36} ${x2} ${baseY} Z`;
}

export function CitadelScene({ variant = 'title', mood = 'default', reducedMotion, className = '' }: CitadelSceneProps) {
  const raw = useId();
  const uid = `ffc${raw.replace(/[^a-zA-Z0-9]/g, '')}`;

  const stars = useMemo<Star[]>(() => {
    const rng = mulberry32(0x5f0a17);
    return Array.from({ length: 128 }, (_, i) => ({
      x: +(rng() * 1600).toFixed(1),
      y: +(8 + Math.pow(rng(), 1.25) * 468).toFixed(1),
      r: +(0.55 + rng() * 1.45).toFixed(2),
      o: +(0.2 + rng() * 0.68).toFixed(2),
      twinkle: i % 3 === 0,
      dur: +(3.2 + rng() * 5.6).toFixed(2),
      delay: +(-rng() * 9).toFixed(2),
    }));
  }, []);

  const snowCount = variant === 'campaign' ? 24 : variant === 'results' ? 20 : 40;

  const far = ridgePath(FAR_PEAKS);
  const mid = ridgePath(MID_PEAKS);

  return (
    <div
      className={cx('ff-title-scene', `ff-title-scene--${variant}`, className)}
      data-variant={variant}
      data-mood={mood}
      data-reduced-motion={reducedMotion ? 'true' : undefined}
      aria-hidden="true"
    >
      <div className="ff-title-sky" />

      <svg
        className="ff-title-scene-svg"
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMax slice"
        focusable="false"
        aria-hidden="true"
      >
        <defs>
          {/* atmosphere */}
          <radialGradient id={`${uid}-auroraGlow`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#69d4ff" stopOpacity="0.22" />
            <stop offset="0.5" stopColor="#6fe3b1" stopOpacity="0.12" />
            <stop offset="1" stopColor="#6fe3b1" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-moonHalo`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#dcefff" stopOpacity="0.46" />
            <stop offset="0.3" stopColor="#b5d8f5" stopOpacity="0.24" />
            <stop offset="0.62" stopColor="#7fb5e0" stopOpacity="0.09" />
            <stop offset="1" stopColor="#7fb5e0" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-moonBody`} cx="0.38" cy="0.34" r="0.72">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.42" stopColor="#eef7ff" />
            <stop offset="0.78" stopColor="#c2dbee" />
            <stop offset="1" stopColor="#9fbcd8" />
          </radialGradient>
          <radialGradient id={`${uid}-citadelGlow`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#8fc3ef" stopOpacity="0.3" />
            <stop offset="0.55" stopColor="#4c8fc4" stopOpacity="0.12" />
            <stop offset="1" stopColor="#4c8fc4" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-mist`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#a8cbe8" stopOpacity="0.2" />
            <stop offset="0.55" stopColor="#7fa9cc" stopOpacity="0.09" />
            <stop offset="1" stopColor="#7fa9cc" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-lamp`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ffe7b8" stopOpacity="0.95" />
            <stop offset="0.3" stopColor="#ffbd76" stopOpacity="0.6" />
            <stop offset="0.65" stopColor="#ff9a52" stopOpacity="0.2" />
            <stop offset="1" stopColor="#ff9a52" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-gateGlow`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ffd28d" stopOpacity="0.8" />
            <stop offset="0.45" stopColor="#ff9f5c" stopOpacity="0.34" />
            <stop offset="1" stopColor="#ff9f5c" stopOpacity="0" />
          </radialGradient>

          {/* aurora */}
          <linearGradient id={`${uid}-aur1`} x1="0" y1="0" x2="1600" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#3dd6a4" stopOpacity="0" />
            <stop offset="0.16" stopColor="#54e0b2" stopOpacity="0.72" />
            <stop offset="0.42" stopColor="#69d4ff" stopOpacity="0.8" />
            <stop offset="0.7" stopColor="#8ea8ff" stopOpacity="0.66" />
            <stop offset="0.88" stopColor="#c7a4ff" stopOpacity="0.46" />
            <stop offset="1" stopColor="#c7a4ff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${uid}-aur2`} x1="560" y1="0" x2="1700" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#4fe0b0" stopOpacity="0" />
            <stop offset="0.28" stopColor="#5be0c0" stopOpacity="0.62" />
            <stop offset="0.62" stopColor="#72d5fb" stopOpacity="0.56" />
            <stop offset="0.86" stopColor="#b6a4ff" stopOpacity="0.44" />
            <stop offset="1" stopColor="#c7a4ff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${uid}-aur3`} x1="0" y1="0" x2="1040" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#6fe3b1" stopOpacity="0" />
            <stop offset="0.3" stopColor="#72d5fb" stopOpacity="0.6" />
            <stop offset="0.68" stopColor="#9fa8ff" stopOpacity="0.5" />
            <stop offset="1" stopColor="#c7a4ff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${uid}-raysGrad`} x1="0" y1="0" x2="0" y2="900" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#e9fffd" stopOpacity="0" />
            <stop offset="0.24" stopColor="#e9fffd" stopOpacity="0.78" />
            <stop offset="0.52" stopColor="#d6f5ff" stopOpacity="0.42" />
            <stop offset="0.8" stopColor="#d6f5ff" stopOpacity="0" />
          </linearGradient>
          <pattern id={`${uid}-raysA`} width="27" height="900" patternUnits="userSpaceOnUse">
            <rect x="8" width="3.5" height="900" fill={`url(#${uid}-raysGrad)`} />
            <rect x="20" width="1.6" height="900" fill={`url(#${uid}-raysGrad)`} opacity="0.6" />
          </pattern>
          <pattern id={`${uid}-raysB`} width="19" height="900" patternUnits="userSpaceOnUse" patternTransform="skewX(-7)">
            <rect x="6" width="2.4" height="900" fill={`url(#${uid}-raysGrad)`} />
          </pattern>

          <filter id={`${uid}-blurLg`} x="-20%" y="-60%" width="140%" height="220%">
            <feGaussianBlur stdDeviation="24" />
          </filter>
          <filter id={`${uid}-blurMd`} x="-10%" y="-40%" width="120%" height="180%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
          <filter id={`${uid}-blurSm`} x="-10%" y="-30%" width="120%" height="160%">
            <feGaussianBlur stdDeviation="1.4" />
          </filter>

          {/* mountains */}
          <linearGradient id={`${uid}-far`} x1="0" y1="420" x2="0" y2="860" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#3a5d80" />
            <stop offset="0.42" stopColor="#223f5d" />
            <stop offset="1" stopColor="#0d1e33" />
          </linearGradient>
          <linearGradient id={`${uid}-mid`} x1="0" y1="560" x2="0" y2="900" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#1c3652" />
            <stop offset="0.5" stopColor="#0e2136" />
            <stop offset="1" stopColor="#071322" />
          </linearGradient>

          {/* citadel materials */}
          <linearGradient id={`${uid}-keep`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#1a3049" />
            <stop offset="0.45" stopColor="#0f2036" />
            <stop offset="1" stopColor="#081525" />
          </linearGradient>
          <linearGradient id={`${uid}-keepRoof`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#35577b" />
            <stop offset="0.4" stopColor="#1b3552" />
            <stop offset="1" stopColor="#0a1829" />
          </linearGradient>
          <linearGradient id={`${uid}-tower`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#1c3350" />
            <stop offset="0.55" stopColor="#102238" />
            <stop offset="1" stopColor="#081524" />
          </linearGradient>
          <linearGradient id={`${uid}-roof`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2d4b6b" />
            <stop offset="0.5" stopColor="#162d47" />
            <stop offset="1" stopColor="#091727" />
          </linearGradient>
          <linearGradient id={`${uid}-wall`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#162b43" />
            <stop offset="1" stopColor="#0a1628" />
          </linearGradient>
          <linearGradient id={`${uid}-cliff`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#13263d" />
            <stop offset="0.4" stopColor="#0a1728" />
            <stop offset="1" stopColor="#03070d" />
          </linearGradient>
          <linearGradient id={`${uid}-road`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2a3c52" />
            <stop offset="0.35" stopColor="#16283d" />
            <stop offset="1" stopColor="#0b1727" />
          </linearGradient>
          <linearGradient id={`${uid}-snow`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#132845" />
            <stop offset="0.55" stopColor="#0a192d" />
            <stop offset="1" stopColor="#04090f" />
          </linearGradient>
          <linearGradient id={`${uid}-driftRim`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#cfe9ff" stopOpacity="0.5" />
            <stop offset="0.6" stopColor="#7fb0d8" stopOpacity="0.12" />
            <stop offset="1" stopColor="#7fb0d8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${uid}-banner`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a23a42" />
            <stop offset="0.55" stopColor="#7a2430" />
            <stop offset="1" stopColor="#3f111c" />
          </linearGradient>
          <linearGradient id={`${uid}-icefall`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#b9e8ff" stopOpacity="0.5" />
            <stop offset="0.6" stopColor="#7cc6ee" stopOpacity="0.24" />
            <stop offset="1" stopColor="#7cc6ee" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${uid}-gateWarm`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffcf8c" stopOpacity="0.38" />
            <stop offset="1" stopColor="#ffcf8c" stopOpacity="0" />
          </linearGradient>

          {/* reusable foreground pine */}
          <g id={`${uid}-pine`}>
            <path d="M 0 -108 L -14 -70 L -7 -72 L -23 -38 L -12 -41 L -32 0 L 32 0 L 12 -41 L 23 -38 L 7 -72 L 14 -70 Z" />
            <rect x="-3.4" y="0" width="6.8" height="13" rx="1.4" />
          </g>
          <g id={`${uid}-pine-b`}>
            <path d="M 0 -86 L -10 -56 L -4 -58 L -17 -28 L -8 -31 L -24 0 L 24 0 L 8 -31 L 17 -28 L 4 -58 L 10 -56 Z" />
            <rect x="-2.8" y="0" width="5.6" height="11" rx="1.2" />
          </g>
        </defs>

        {/* ── stars ─────────────────────────────────────────────────────── */}
        <g className="ff-title-stars">
          {stars.map((s, i) => (
            <circle
              key={i}
              className={s.twinkle ? 'ff-title-star ff-title-star--twinkle' : 'ff-title-star'}
              cx={s.x}
              cy={s.y}
              r={s.r}
              fill={i % 11 === 0 ? '#ffe9c4' : '#e6f4ff'}
              style={
                s.twinkle
                  ? ({ opacity: s.o, animationDuration: `${s.dur}s`, animationDelay: `${s.delay}s`, '--ff-star-o': s.o } as CSSProperties)
                  : { opacity: s.o }
              }
            />
          ))}
        </g>

        {/* ── moon ──────────────────────────────────────────────────────── */}
        <g className="ff-title-moon" transform="translate(1218 196)">
          <circle r="232" fill={`url(#${uid}-moonHalo)`} />
          <circle r="128" fill="none" stroke="#b9dcf7" strokeOpacity="0.14" strokeWidth="1.2" />
          <circle r="116" fill="none" stroke="#cfe8fb" strokeOpacity="0.2" strokeWidth="5" strokeDasharray="2 14" />
          <circle r="72" fill={`url(#${uid}-moonBody)`} />
          <g fill="#7c9bb8" opacity="0.26">
            <ellipse cx="-24" cy="-16" rx="15" ry="13" />
            <ellipse cx="20" cy="9" rx="11" ry="10" />
            <ellipse cx="-7" cy="28" rx="9" ry="7" />
            <ellipse cx="31" cy="-27" rx="7" ry="6" />
            <ellipse cx="-38" cy="20" rx="6" ry="8" />
            <ellipse cx="4" cy="-35" rx="5" ry="4" />
          </g>
          <g fill="#ffffff" opacity="0.55">
            <ellipse cx="-26" cy="-19" rx="10" ry="8" />
            <ellipse cx="17" cy="5" rx="7" ry="6" />
          </g>
          <circle r="72" fill="none" stroke="#ffffff" strokeOpacity="0.42" strokeWidth="1" />
        </g>

        {/* ── aurora ────────────────────────────────────────────────────── */}
        <ellipse cx="820" cy="270" rx="790" ry="210" fill={`url(#${uid}-auroraGlow)`} />
        <g className="ff-title-aurora-band ff-title-aurora-band--3">
          <path d={AURORA_HIGH} fill={`url(#${uid}-aur3)`} filter={`url(#${uid}-blurLg)`} opacity="0.66" />
          <path d={AURORA_HIGH} fill={`url(#${uid}-raysB)`} filter={`url(#${uid}-blurMd)`} opacity="0.5" />
        </g>
        <g className="ff-title-aurora-band ff-title-aurora-band--1">
          <path d={AURORA_MAIN} fill={`url(#${uid}-aur1)`} filter={`url(#${uid}-blurLg)`} opacity="0.9" />
          <path d={AURORA_MAIN} fill={`url(#${uid}-raysA)`} filter={`url(#${uid}-blurMd)`} opacity="0.62" />
        </g>
        <g className="ff-title-aurora-band ff-title-aurora-band--2">
          <path d={AURORA_LOW} fill={`url(#${uid}-aur2)`} filter={`url(#${uid}-blurLg)`} opacity="0.72" />
          <path d={AURORA_LOW} fill={`url(#${uid}-raysB)`} filter={`url(#${uid}-blurMd)`} opacity="0.42" />
        </g>

        {/* ── far mountains ─────────────────────────────────────────────── */}
        <path d={far} fill={`url(#${uid}-far)`} />
        <g fill="#d9ecfc" opacity="0.4">
          {FAR_CAPS.map(([x, y, w, h], i) => (
            <path key={i} d={snowCap(x, y, w, h)} />
          ))}
        </g>
        <path d={FAR_PEAKS.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ')} fill="none" stroke="#d7ecff" strokeOpacity="0.22" strokeWidth="1.6" />

        <ellipse className="ff-title-mist ff-title-mist--a" cx="640" cy="640" rx="780" ry="70" fill={`url(#${uid}-mist)`} />

        {/* ── mid mountains ─────────────────────────────────────────────── */}
        <path d={mid} fill={`url(#${uid}-mid)`} />
        <g fill="#d3e8fb" opacity="0.3">
          {MID_CAPS.map(([x, y, w, h], i) => (
            <path key={i} d={snowCap(x, y, w, h)} />
          ))}
        </g>
        <path d={MID_PEAKS.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ')} fill="none" stroke="#d7ecff" strokeOpacity="0.18" strokeWidth="1.4" />

        {/* distant watchtower on the pass (worldbuilding) */}
        <g className="ff-title-watchtower" transform="translate(806 512)" opacity="0.85">
          <path d="M -3 0 L -3 -22 L -5 -22 L 0 -34 L 5 -22 L 3 -22 L 3 0 Z" fill="#0c1c30" />
          <circle cx="0" cy="-16" r="1.6" className="ff-title-window" />
          <circle cx="0" cy="-28" r="7" fill={`url(#${uid}-lamp)`} opacity="0.55" />
        </g>

        <ellipse className="ff-title-mist ff-title-mist--b" cx="1020" cy="690" rx="680" ry="74" fill={`url(#${uid}-mist)`} />

        {/* warm aura behind the citadel */}
        <ellipse cx="1160" cy="660" rx="470" ry="230" fill={`url(#${uid}-citadelGlow)`} />

        {/* ── the citadel ───────────────────────────────────────────────── */}
        <g className="ff-title-citadel">
          {/* far back spires */}
          <g opacity="0.82">
            <path d="M 1050 610 L 1056 432 L 1062 432 L 1068 610 Z" fill="#0b1a2c" />
            <path d="M 1042 436 L 1059 370 L 1076 436 Z" fill="#10243a" />
            <path d="M 1051 436 C 1055 414 1058 396 1059 370 C 1061 396 1064 414 1068 436 Z" fill="#b6d8f2" opacity="0.26" />
            <path d="M 1372 700 L 1378 536 L 1384 536 L 1390 700 Z" fill="#0a182a" />
            <path d="M 1368 540 L 1381 470 L 1394 540 Z" fill="#0f2135" />
          </g>

          {/* cliff / crag */}
          <path
            d="M 820 900 L 836 810 L 862 778 L 892 752 L 922 740 L 980 744 L 1040 738 L 1130 744 L 1220 738 L 1300 746 L 1352 742 L 1400 756 L 1440 780 L 1478 814 L 1504 900 Z"
            fill={`url(#${uid}-cliff)`}
          />
          <path d="M 892 752 L 922 740 L 980 744 L 1040 738 L 1130 744 L 1220 738 L 1300 746 L 1352 742 L 1400 756 L 1440 780" fill="none" stroke="#cfe8ff" strokeOpacity="0.34" strokeWidth="3" strokeLinecap="round" />
          {/* rock facets */}
          <g fill="#1c3550" opacity="0.55">
            <path d="M 902 760 L 950 752 L 934 800 L 890 806 Z" opacity="0.45" />
            <path d="M 1012 750 L 1080 748 L 1050 796 L 1002 790 Z" opacity="0.38" />
            <path d="M 1228 752 L 1300 750 L 1330 800 L 1250 796 Z" opacity="0.34" />
            <path d="M 1360 750 L 1420 766 L 1462 810 L 1396 800 Z" opacity="0.42" />
            <path d="M 842 808 L 900 782 L 884 836 L 824 850 Z" opacity="0.34" />
          </g>
          <g fill="#d3e8fb" opacity="0.28">
            <ellipse cx="900" cy="754" rx="34" ry="5" />
            <ellipse cx="1250" cy="744" rx="44" ry="5" />
            <ellipse cx="1392" cy="758" rx="26" ry="4" />
            <ellipse cx="990" cy="748" rx="22" ry="4" />
          </g>
          {/* frozen ribbon of water on the crag */}
          <path d="M 852 782 C 848 818 858 842 850 878 L 870 892 C 878 850 868 820 872 788 Z" fill={`url(#${uid}-icefall)`} className="ff-title-icefall" />

          {/* keep body */}
          <path d="M 1058 742 L 1076 500 L 1192 500 L 1210 742 Z" fill={`url(#${uid}-keep)`} />
          {/* buttresses */}
          <path d="M 1066 742 L 1078 566 L 1092 566 L 1086 742 Z" fill="#1b314c" opacity="0.7" />
          <path d="M 1202 742 L 1190 566 L 1176 566 L 1182 742 Z" fill="#081523" opacity="0.8" />
          {/* stone courses */}
          <g stroke="#9cc4e6" strokeOpacity="0.09" strokeWidth="1.2">
            <path d="M 1082 540 H 1186" />
            <path d="M 1080 590 H 1188" />
            <path d="M 1075 640 H 1193" />
            <path d="M 1071 690 H 1197" />
          </g>

          {/* keep parapet + crenellations */}
          <rect x="1068" y="494" width="132" height="12" rx="1.6" fill="#18304a" />
          <path d={merlonPath(1074, 1194, 494, 13, 9, 13)} fill="#1e3854" />
          <path d={merlonPath(1074, 1194, 494, 13, 9, 13)} fill="none" stroke="#d7ecff" strokeOpacity="0.28" strokeWidth="1.4" transform="translate(0 -12)" />

          {/* keep great roof */}
          <path d={gothicRoof(1133, 282, 500, 1054, 1212, 1133)} fill={`url(#${uid}-keepRoof)`} />
          <path d={gothicRoof(1133, 282, 500, 1054, 1212, 1133)} fill="none" stroke="#d7ecff" strokeOpacity="0.26" strokeWidth="1.6" />
          <path d="M 1058 497 C 1088 455 1112 372 1133 282 C 1126 330 1120 364 1109 396 C 1094 438 1078 470 1066 497 Z" fill="#d8edff" opacity="0.36" />
          <path d="M 1178 476 C 1188 486 1199 494 1208 500 L 1182 500 Z" fill="#d8edff" opacity="0.2" />
          <g stroke="#c8e4fa" strokeOpacity="0.14" strokeWidth="1.2" fill="none">
            <path d="M 1133 282 C 1130 360 1110 440 1086 500" />
            <path d="M 1133 282 C 1138 360 1160 440 1180 500" />
            <path d="M 1133 282 L 1133 500" />
          </g>
          <path d="M 1054 500 H 1212" stroke="#e2bb79" strokeOpacity="0.62" strokeWidth="2" />
          <path d="M 1133 286 V 260" stroke="#f4c978" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="1133" cy="257" r="5.4" fill="#ffe3ad" />
          <circle className="ff-title-beacon" cx="1133" cy="257" r="30" fill={`url(#${uid}-lamp)`} />
          <path className="ff-title-flag" d="M 1134 263 C 1144 258 1152 266 1162 260 L 1156 271 L 1162 280 C 1152 282 1144 276 1134 281 Z" fill="#b23c44" />

          {/* little corner pinnacles on the keep parapet */}
          <path d="M 1072 494 L 1080 428 L 1088 494 Z" fill="#1b3653" />
          <path d="M 1073 494 L 1080 430 L 1082 494 Z" fill="#d8edff" opacity="0.28" />
          <path d="M 1182 494 L 1190 436 L 1198 494 Z" fill="#162d47" />
          <path d="M 1184 494 L 1190 438 L 1192 494 Z" fill="#d8edff" opacity="0.22" />

          {/* keep windows */}
          <g className="ff-title-windows ff-title-window--flicker" style={{ animationDelay: '1.2s' }}>
            <path d={lancet(1125, 520, 18, 60)} className="ff-title-window" />
            <path d={lancet(1092, 534, 12, 42)} className="ff-title-window ff-title-window--dim" />
            <path d={lancet(1162, 534, 12, 42)} className="ff-title-window ff-title-window--dim" />
            <path d={lancet(1131, 386, 11, 24)} className="ff-title-window ff-title-window--dim" />
            <path d={lancet(1090, 606, 11, 24)} className="ff-title-window ff-title-window--dim" />
            <path d={lancet(1164, 606, 11, 24)} className="ff-title-window ff-title-window--dim" />
          </g>
          <g stroke="#0a1420" strokeOpacity="0.7" strokeWidth="1.4">
            <path d="M 1134 522 V 580 M 1125 548 H 1143" />
            <path d="M 1137 388 V 410" />
          </g>

          {/* keep banners */}
          <g>
            <path d="M 1120 524 H 1128" stroke="#c9a565" strokeWidth="2" />
            <path d="M 1121 524 H 1127 V 584 L 1124 592 L 1121 584 Z" fill={`url(#${uid}-banner)`} />
            <path d="M 1124 540 L 1127 545 L 1124 550 L 1121 545 Z" fill="#f4c978" opacity="0.9" />
            <path d="M 1142 524 H 1150" stroke="#c9a565" strokeWidth="2" />
            <path d="M 1143 524 H 1149 V 584 L 1146 592 L 1143 584 Z" fill={`url(#${uid}-banner)`} />
            <path d="M 1146 540 L 1149 545 L 1146 550 L 1143 545 Z" fill="#f4c978" opacity="0.9" />
          </g>

          {/* curtain wall */}
          <path d={merlonPath(892, 1348, 662, 17, 12, 13)} fill="#1a314a" />
          <rect x="892" y="662" width="456" height="82" fill={`url(#${uid}-wall)`} />
          <path d="M 892 662 H 1348" stroke="#d7ecff" strokeOpacity="0.3" strokeWidth="2" />
          <g stroke="#a5c9e8" strokeOpacity="0.1" strokeWidth="1.2">
            <path d="M 900 686 H 1340" />
            <path d="M 900 710 H 1340" />
          </g>
          <g stroke="#a5c9e8" strokeOpacity="0.08" strokeWidth="1.2">
            <path d="M 940 666 V 738 M 990 666 V 738 M 1034 666 V 738 M 1228 666 V 738 M 1276 666 V 738 M 1320 666 V 738" />
          </g>

          {/* left tower */}
          <g>
            <path d="M 916 744 L 926 528 L 984 528 L 994 744 Z" fill={`url(#${uid}-tower)`} />
            <path d="M 922 528 L 932 540 L 932 744 L 916 744 Z" fill="#1f3853" opacity="0.55" />
            <path d={merlonPath(920, 990, 524, 12, 9, 12)} fill="#1e3854" />
            <rect x="918" y="520" width="74" height="9" rx="1.4" fill="#1a314a" />
            <path d={gothicRoof(953, 384, 522, 908, 998, 953)} fill={`url(#${uid}-roof)`} />
            <path d={gothicRoof(953, 384, 522, 908, 998, 953)} fill="none" stroke="#d7ecff" strokeOpacity="0.26" strokeWidth="1.5" />
            <path d="M 912 519 C 932 488 944 430 953 384 C 948 424 940 462 928 492 C 922 506 916 516 914 520 Z" fill="#d8edff" opacity="0.34" />
            <g stroke="#c8e4fa" strokeOpacity="0.13" strokeWidth="1.1" fill="none">
              <path d="M 953 384 C 950 430 938 480 922 522" />
              <path d="M 953 384 C 958 430 970 480 984 522" />
              <path d="M 953 384 V 522" />
            </g>
            <path d="M 908 522 H 998" stroke="#e2bb79" strokeOpacity="0.55" strokeWidth="1.8" />
            <path d="M 953 388 V 368" stroke="#f4c978" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="953" cy="366" r="3.6" fill="#ffe3ad" />
            <circle className="ff-title-beacon ff-title-beacon--slow" cx="953" cy="366" r="20" fill={`url(#${uid}-lamp)`} />
            <g className="ff-title-windows ff-title-window--flicker" style={{ animationDelay: '2.6s' }}>
              <path d={lancet(947, 562, 12, 40)} className="ff-title-window" />
              <path d={lancet(947, 628, 12, 34)} className="ff-title-window ff-title-window--dim" />
              <path d={lancet(933, 594, 7, 18)} className="ff-title-window ff-title-window--dim" />
              <path d={lancet(968, 594, 7, 18)} className="ff-title-window ff-title-window--dim" />
            </g>
            <path d="M 953 560 V 602 M 947 576 H 959" stroke="#0a1420" strokeOpacity="0.65" strokeWidth="1.2" />
            <path d="M 964 604 H 972" stroke="#c9a565" strokeWidth="1.8" />
            <path d="M 965 604 H 971 V 648 L 968 655 L 965 648 Z" fill={`url(#${uid}-banner)`} />
            <path d="M 968 617 L 970.5 621 L 968 625 L 965.5 621 Z" fill="#f4c978" opacity="0.9" />
          </g>

          {/* right tower */}
          <g>
            <path d="M 1272 744 L 1282 540 L 1340 540 L 1350 744 Z" fill={`url(#${uid}-tower)`} />
            <path d="M 1278 540 L 1288 552 L 1288 744 L 1272 744 Z" fill="#1f3853" opacity="0.5" />
            <path d={merlonPath(1278, 1346, 536, 12, 9, 12)} fill="#1e3854" />
            <rect x="1275" y="532" width="72" height="9" rx="1.4" fill="#1a314a" />
            <path d={gothicRoof(1311, 398, 534, 1266, 1356, 1311)} fill={`url(#${uid}-roof)`} />
            <path d={gothicRoof(1311, 398, 534, 1266, 1356, 1311)} fill="none" stroke="#d7ecff" strokeOpacity="0.26" strokeWidth="1.5" />
            <path d="M 1270 531 C 1290 500 1302 442 1311 398 C 1306 438 1298 476 1286 506 C 1280 520 1274 528 1272 532 Z" fill="#d8edff" opacity="0.34" />
            <g stroke="#c8e4fa" strokeOpacity="0.13" strokeWidth="1.1" fill="none">
              <path d="M 1311 398 C 1308 444 1296 492 1280 534" />
              <path d="M 1311 398 C 1316 444 1328 492 1342 534" />
              <path d="M 1311 398 V 534" />
            </g>
            <path d="M 1266 534 H 1356" stroke="#e2bb79" strokeOpacity="0.55" strokeWidth="1.8" />
            <path d="M 1311 402 V 382" stroke="#f4c978" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="1311" cy="380" r="3.6" fill="#ffe3ad" />
            <circle className="ff-title-beacon ff-title-beacon--slow" cx="1311" cy="380" r="20" fill={`url(#${uid}-lamp)`} />
            <g className="ff-title-windows ff-title-window--flicker" style={{ animationDelay: '0.4s' }}>
              <path d={lancet(1305, 578, 12, 40)} className="ff-title-window" />
              <path d={lancet(1305, 642, 12, 32)} className="ff-title-window ff-title-window--dim" />
              <path d={lancet(1291, 608, 7, 18)} className="ff-title-window ff-title-window--dim" />
              <path d={lancet(1326, 608, 7, 18)} className="ff-title-window ff-title-window--dim" />
            </g>
            <path d="M 1311 576 V 618 M 1305 592 H 1317" stroke="#0a1420" strokeOpacity="0.65" strokeWidth="1.2" />
          </g>

          {/* left mid turret */}
          <g>
            <path d="M 998 746 L 1004 612 L 1040 612 L 1046 746 Z" fill={`url(#${uid}-tower)`} />
            <path d={merlonPath(1000, 1044, 608, 9, 7, 10)} fill="#1e3854" />
            <rect x="998" y="604" width="48" height="8" rx="1.2" fill="#1a314a" />
            <path d={gothicRoof(1021, 536, 606, 990, 1052, 1021)} fill={`url(#${uid}-roof)`} />
            <path d={gothicRoof(1021, 536, 606, 990, 1052, 1021)} fill="none" stroke="#d7ecff" strokeOpacity="0.24" strokeWidth="1.3" />
            <path d="M 993 603 C 1004 586 1014 558 1021 536 C 1017 564 1010 590 1002 604 Z" fill="#d8edff" opacity="0.32" />
            <path d="M 990 606 H 1052" stroke="#e2bb79" strokeOpacity="0.5" strokeWidth="1.6" />
            <circle cx="1021" cy="536" r="2.8" fill="#ffe3ad" />
            <g className="ff-title-windows ff-title-window--flicker" style={{ animationDelay: '3.4s' }}>
              <path d={lancet(1016, 636, 10, 30)} className="ff-title-window" />
              <path d={lancet(1016, 684, 10, 22)} className="ff-title-window ff-title-window--dim" />
            </g>
          </g>

          {/* right mid turret */}
          <g>
            <path d="M 1202 746 L 1208 600 L 1240 600 L 1246 746 Z" fill={`url(#${uid}-tower)`} />
            <path d={merlonPath(1204, 1244, 596, 9, 7, 10)} fill="#1e3854" />
            <rect x="1202" y="592" width="44" height="8" rx="1.2" fill="#1a314a" />
            <path d={gothicRoof(1223, 522, 594, 1194, 1252, 1223)} fill={`url(#${uid}-roof)`} />
            <path d={gothicRoof(1223, 522, 594, 1194, 1252, 1223)} fill="none" stroke="#d7ecff" strokeOpacity="0.24" strokeWidth="1.3" />
            <path d="M 1197 591 C 1207 574 1216 548 1223 522 C 1219 550 1213 578 1205 592 Z" fill="#d8edff" opacity="0.3" />
            <path d="M 1194 594 H 1252" stroke="#e2bb79" strokeOpacity="0.5" strokeWidth="1.6" />
            <circle cx="1223" cy="522" r="2.8" fill="#ffe3ad" />
            <g className="ff-title-windows ff-title-window--flicker" style={{ animationDelay: '4.1s' }}>
              <path d={lancet(1218, 628, 10, 28)} className="ff-title-window" />
              <path d={lancet(1218, 674, 10, 22)} className="ff-title-window ff-title-window--dim" />
            </g>
          </g>

          {/* gatehouse buttresses */}
          <g>
            <path d="M 1080 746 L 1084 628 L 1106 628 L 1108 746 Z" fill="#1d3652" />
            <path d={merlonPath(1082, 1108, 626, 8, 6, 10)} fill="#24415f" />
            <path d="M 1080 746 L 1084 628" stroke="#cfe8ff" strokeOpacity="0.24" strokeWidth="1.6" />
            <path d={lancet(1089, 662, 8, 22)} className="ff-title-window ff-title-window--dim" />

            <path d="M 1158 746 L 1160 628 L 1182 628 L 1186 746 Z" fill="#12263d" />
            <path d={merlonPath(1158, 1184, 626, 8, 6, 10)} fill="#1a314a" />
            <path d="M 1182 628 L 1186 746" stroke="#cfe8ff" strokeOpacity="0.18" strokeWidth="1.6" />
            <path d={lancet(1170, 662, 8, 22)} className="ff-title-window ff-title-window--dim" />
          </g>

          {/* gate: warm light spilling from the arch */}
          <ellipse cx="1133" cy="722" rx="34" ry="28" fill={`url(#${uid}-gateGlow)`} />
          <path d="M 1108 742 L 1108 710 Q 1108 688 1133 684 Q 1158 688 1158 710 L 1158 742 Z" fill="#050b13" />
          <path d="M 1108 742 L 1108 710 Q 1108 688 1133 684 Q 1158 688 1158 710 L 1158 742" fill="none" stroke="#e2bb79" strokeOpacity="0.72" strokeWidth="2.6" />
          <g stroke="#a9c6e2" strokeOpacity="0.32" strokeWidth="1.6">
            <path d="M 1117 700 V 742 M 1125 692 V 742 M 1133 689 V 742 M 1141 692 V 742 M 1149 700 V 742" />
            <path d="M 1110 710 H 1156 M 1110 724 H 1156" />
          </g>
          <path d="M 1112 738 C 1116 726 1124 720 1133 720 C 1142 720 1150 726 1154 738 Z" fill="#ffbe75" opacity="0.3" />

          {/* wall torches */}
          <g>
            <path d="M 1094 700 H 1098 V 686 H 1094 Z" fill="#0a1420" />
            <path d="M 1096 684 C 1092 679 1092 675 1096 671 C 1100 675 1100 679 1096 684 Z" fill="#ffd28d" className="ff-title-window--flicker" />
            <circle cx="1096" cy="677" r="20" fill={`url(#${uid}-lamp)`} opacity="0.8" />
            <path d="M 1172 700 H 1176 V 686 H 1172 Z" fill="#0a1420" />
            <path d="M 1174 684 C 1170 679 1170 675 1174 671 C 1178 675 1178 679 1174 684 Z" fill="#ffd28d" className="ff-title-window--flicker" style={{ animationDelay: '1.8s' }} />
            <circle cx="1174" cy="677" r="20" fill={`url(#${uid}-lamp)`} opacity="0.8" />
          </g>

          {/* causeway from the gate */}
          <path d="M 1116 738 C 1076 762 1040 781 982 804 C 916 830 876 860 844 900 L 938 900 C 964 868 1000 847 1056 826 C 1106 807 1146 778 1152 742 Z" fill={`url(#${uid}-road)`} />
          <path d="M 1116 738 C 1076 762 1040 781 982 804 C 916 830 876 860 844 900" fill="none" stroke="#d0e7fb" strokeOpacity="0.32" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M 1152 742 C 1146 778 1106 807 1056 826 C 1000 847 964 868 938 900" fill="none" stroke="#d0e7fb" strokeOpacity="0.24" strokeWidth="3" strokeLinecap="round" />
          <path d="M 1134 742 C 1104 780 1020 812 940 862 L 900 900 L 938 900 C 964 868 1000 847 1056 826 C 1106 807 1146 778 1152 742 Z" fill={`url(#${uid}-gateWarm)`} />
          <g stroke="#d8ecff" strokeOpacity="0.14" strokeWidth="2">
            <path d="M 1088 780 L 1102 790 M 1030 806 L 1046 816 M 964 836 L 980 848 M 902 878 L 920 888" />
          </g>

          {/* lanterns on the causeway */}
          {[{ x: 1072, y: 780 }, { x: 992, y: 814 }, { x: 914, y: 856 }].map((l, i) => (
            <g key={i} transform={`translate(${l.x} ${l.y})`}>
              <circle cx="0" cy="-28" r="30" fill={`url(#${uid}-lamp)`} opacity="0.85" />
              <path d="M -1.4 0 V -25" stroke="#0b1522" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M -5 -27 H 5 M -4 -25 L -3 -18 H 3 L 4 -25" stroke="#091320" strokeWidth="2.2" strokeLinejoin="round" fill="#0b1522" />
              <rect x="-2.8" y="-23" width="5.6" height="6" rx="1.2" className="ff-title-window" />
            </g>
          ))}
        </g>

        {/* ── foreground snow + pines ───────────────────────────────────── */}
        <g className="ff-title-foreground">
          <path
            d="M 0 900 L 0 846 C 120 800 250 802 360 836 C 470 870 560 874 660 856 C 770 836 850 868 950 884 C 1090 906 1260 872 1400 838 C 1480 820 1550 812 1600 800 L 1600 900 Z"
            fill={`url(#${uid}-snow)`}
          />
          <path
            d="M 0 846 C 120 800 250 802 360 836 C 470 870 560 874 660 856 C 770 836 850 868 950 884 C 1090 906 1260 872 1400 838 C 1480 820 1550 812 1600 800"
            fill="none"
            stroke="#cfe8ff"
            strokeOpacity="0.26"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <g opacity="0.5" fill="#b9d8f2">
            <circle cx="132" cy="878" r="1.6" />
            <circle cx="236" cy="862" r="1.3" />
            <circle cx="420" cy="884" r="1.7" />
            <circle cx="560" cy="872" r="1.2" />
            <circle cx="1178" cy="884" r="1.5" />
            <circle cx="1306" cy="866" r="1.4" />
            <circle cx="1492" cy="856" r="1.6" />
          </g>
          {FOREGROUND_PINES.map((p, i) => (
            <use
              key={i}
              href={`#${uid}-${i % 3 === 1 ? 'pine-b' : 'pine'}`}
              transform={`translate(${p.x} ${p.y}) scale(${p.s})`}
              fill="#040b15"
              opacity={p.o ?? 1}
            />
          ))}
          {/* faint moon-rim on the tallest pines */}
          <g fill="#bfe2fb" opacity="0.2">
            <path d="M 8 795 L 0 812 L 6 810 L 0 826 Z" />
            <path d="M 1592 795 L 1584 812 L 1590 810 L 1584 826 Z" />
          </g>
        </g>

        {/* ── embers ────────────────────────────────────────────────────── */}
        <g className="ff-title-embers">
          {EMBERS.map((e, i) => {
            const style = {
              animationDelay: `${e.delay}s`,
              animationDuration: `${e.dur}s`,
              '--ff-ember-dx': `${e.dx}px`,
            } as CSSProperties;
            return <circle key={i} className="ff-title-ember" cx={e.x} cy={e.y} r={e.r} style={style} />;
          })}
        </g>
      </svg>

      {/* colour + vignette grade over the whole illustration */}
      <div className="ff-title-scene-grade" />
      <Snowfall count={snowCount} seed={variant === 'title' ? 37 : 53} className="ff-title-snow--scene" />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* MapMiniature — top-down miniature of a pass built from MAPS + path preview  */
/* -------------------------------------------------------------------------- */

interface MiniPalette {
  bgA: string;
  bgB: string;
  bgC: string;
  water: string;
  forest: string;
  forestLit: string;
  rock: string;
  rockLit: string;
  pathA: string;
  pathB: string;
}

const MINI_PALETTES: Record<Biome, MiniPalette> = {
  glacier: {
    bgA: '#14334e',
    bgB: '#0c2238',
    bgC: '#06121f',
    water: '#7dd3fc',
    forest: '#1e4a5e',
    forestLit: '#3a7a8e',
    rock: '#48657c',
    rockLit: '#7996ab',
    pathA: '#b1c6d8',
    pathB: '#5e7a92',
  },
  twilight: {
    bgA: '#24224d',
    bgB: '#151431',
    bgC: '#090818',
    water: '#c4b5fd',
    forest: '#3a3468',
    forestLit: '#67609e',
    rock: '#575183',
    rockLit: '#8f88bd',
    pathA: '#c3bce6',
    pathB: '#6f689b',
  },
  eclipse: {
    bgA: '#3a1c3d',
    bgB: '#211026',
    bgC: '#0d0612',
    water: '#f0abfc',
    forest: '#4a2a55',
    forestLit: '#7e4b8d',
    rock: '#6a4574',
    rockLit: '#a678ad',
    pathA: '#e0b9e4',
    pathB: '#84598e',
  },
  drowned: {
    bgA: '#1e4b4c',
    bgB: '#102d32',
    bgC: '#05171c',
    water: '#7fe3cf',
    forest: '#1d4e4a',
    forestLit: '#3b8376',
    rock: '#50716c',
    rockLit: '#86a69b',
    pathA: '#d8d4b6',
    pathB: '#788272',
  },
  ember: {
    bgA: '#4a2524',
    bgB: '#2a1617',
    bgC: '#10090b',
    water: '#ffad6a',
    forest: '#3a221b',
    forestLit: '#7a432c',
    rock: '#644d43',
    rockLit: '#a2826e',
    pathA: '#e5c8a8',
    pathB: '#876c57',
  },
  astral: {
    bgA: '#262c68',
    bgB: '#141940',
    bgC: '#060a20',
    water: '#92eaf5',
    forest: '#262f68',
    forestLit: '#5262a8',
    rock: '#5b659e',
    rockLit: '#98a2d8',
    pathA: '#d6dcff',
    pathB: '#7a86bd',
  },};

export interface MapMiniatureProps {
  map: MapDef;
  className?: string;
}

export function MapMiniature({ map, className = '' }: MapMiniatureProps) {
  const raw = useId();
  const uid = `ffm${raw.replace(/[^a-zA-Z0-9]/g, '')}`;
  const pal = MINI_PALETTES[map.biome];
  const pathD = getPathPreview(map.id);
  const accent = map.accent;

  const { forest, rocks, water, specks } = useMemo(() => {
    const f: Array<{ x: number; y: number; v: number }> = [];
    const r: Array<{ x: number; y: number; s: number }> = [];
    const w: Array<{ x: number; y: number }> = [];
    map.terrain.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === 'F') f.push({ x, y, v: (x * 7 + y * 13) % 3 });
        else if (ch === 'R') r.push({ x, y, s: 0.8 + ((x * 3 + y * 5) % 4) * 0.12 });
        else if (ch === '~') w.push({ x, y });
      }
    });
    const rng = mulberry32(map.id.length * 977 + map.pathLength);
    const sp = Array.from({ length: 26 }, () => ({ x: rng() * 1536, y: rng() * 864, r: 1 + rng() * 2.4, o: 0.1 + rng() * 0.28 }));
    return { forest: f, rocks: r, water: w, specks: sp };
  }, [map]);

  const cell = 48;
  // Entrance / gate markers, clamped into the frame since the path starts/ends off-map.
  const entryX = Math.max(42, map.start.x);
  const entryY = map.start.y;
  const exitX = Math.min(1494, map.exit.x);
  const exitY = map.exit.y;

  return (
    <svg
      className={cx('ff-campaign-mini', className)}
      viewBox="0 0 1536 864"
      preserveAspectRatio="xMidYMid slice"
      focusable="false"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${uid}-bg`} cx="0.4" cy="0.36" r="0.86">
          <stop offset="0" stopColor={pal.bgA} />
          <stop offset="0.55" stopColor={pal.bgB} />
          <stop offset="1" stopColor={pal.bgC} />
        </radialGradient>
        <linearGradient id={`${uid}-path`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={pal.pathA} />
          <stop offset="0.55" stopColor={pal.pathB} />
          <stop offset="1" stopColor={pal.pathB} />
        </linearGradient>
        <linearGradient id={`${uid}-drift`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.14" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${uid}-vignette`} cx="0.5" cy="0.46" r="0.74">
          <stop offset="0" stopColor="#02050b" stopOpacity="0" />
          <stop offset="0.62" stopColor="#02050b" stopOpacity="0.12" />
          <stop offset="1" stopColor="#02050b" stopOpacity="0.72" />
        </radialGradient>
        <filter id={`${uid}-glow`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="15" />
        </filter>
        <filter id={`${uid}-soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.2" />
        </filter>
      </defs>

      {/* frozen ground */}
      <rect width="1536" height="864" fill={`url(#${uid}-bg)`} />
      <rect width="1536" height="864" fill={`url(#${uid}-drift)`} />

      {/* subtle grid of the war table */}
      <g stroke="#dceeff" strokeOpacity="0.045" strokeWidth="1.5">
        {Array.from({ length: 15 }, (_, i) => (
          <path key={`v${i}`} d={`M ${(i + 1) * 96} 0 V 864`} />
        ))}
        {Array.from({ length: 8 }, (_, i) => (
          <path key={`h${i}`} d={`M 0 ${(i + 1) * 96} H 1536`} />
        ))}
      </g>

      {/* frozen water */}
      <g>
        {water.map((w, i) => (
          <g key={i}>
            <rect x={w.x * cell + 2} y={w.y * cell + 2} width={cell - 4} height={cell - 4} rx="14" fill={pal.water} opacity="0.2" />
            <rect x={w.x * cell + 2} y={w.y * cell + 2} width={cell - 4} height={cell - 4} rx="14" fill="none" stroke={pal.water} strokeOpacity="0.24" strokeWidth="1.6" />
            <path d={`M ${w.x * cell + 13} ${w.y * cell + 26} q 9 -8 18 0 M ${w.x * cell + 19} ${w.y * cell + 34} q 7 -6 14 0`} fill="none" stroke="#ffffff" strokeOpacity="0.24" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        ))}
      </g>

      {/* forest cells → small pines */}
      <g>
        {forest.map((f, i) => {
          const bx = f.x * cell;
          const by = f.y * cell;
          const jx = ((f.x * 17 + f.y * 29) % 9) - 4;
          const jy = ((f.x * 11 + f.y * 7) % 9) - 4;
          return (
            <g key={i} transform={`translate(${bx + 24 + jx} ${by + 30 + jy})`}>
              <path d="M 0 -26 L -13 -2 L -4 -4 L -17 16 L 17 16 L 4 -4 L 13 -2 Z" fill={pal.forest} />
              <path d="M 0 -26 L -13 -2 L -4 -4 L -17 16 L 0 16 Z" fill={pal.forestLit} opacity="0.5" />
            </g>
          );
        })}
      </g>

      {/* rock outcrops */}
      <g>
        {rocks.map((r, i) => {
          const cxr = r.x * cell + 24;
          const cyr = r.y * cell + 26;
          const s = r.s;
          return (
            <g key={i} transform={`translate(${cxr} ${cyr}) scale(${s})`}>
              <path d="M -22 14 L -16 -8 L -4 -18 L 14 -13 L 23 4 L 15 18 L -8 20 Z" fill={pal.rock} />
              <path d="M -16 -8 L -4 -18 L 14 -13 L 4 -3 Z" fill={pal.rockLit} opacity="0.65" />
              <path d="M -4 -3 L 4 -3 L 9 9 L -8 12 Z" fill="#000000" opacity="0.16" />
            </g>
          );
        })}
      </g>

      {/* snow specks */}
      <g fill="#ffffff">
        {specks.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} opacity={s.o} />
        ))}
      </g>

      {/* the road */}
      <g>
        <path d={pathD} fill="none" stroke="#02060d" strokeWidth="64" strokeLinecap="round" strokeLinejoin="round" opacity="0.72" />
        <path d={pathD} fill="none" stroke={accent} strokeWidth="44" strokeLinecap="round" strokeLinejoin="round" opacity="0.4" filter={`url(#${uid}-glow)`} />
        <path d={pathD} fill="none" stroke={`url(#${uid}-path)`} strokeWidth="29" strokeLinecap="round" strokeLinejoin="round" />
        <path d={pathD} fill="none" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 -7)" />
        <path d={pathD} fill="none" stroke="#f0f8ff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 26" opacity="0.62" />
      </g>

      {/* gate marker at the exit */}
      <g transform={`translate(${exitX} ${exitY})`}>
        <circle r="46" fill={accent} opacity="0.16" filter={`url(#${uid}-glow)`} />
        <circle r="30" fill="#081422" stroke={accent} strokeOpacity="0.75" strokeWidth="3" />
        <path d="M -9 14 V -2 Q -9 -12 0 -14 Q 9 -12 9 -2 V 14" fill="none" stroke="#ffe3ad" strokeWidth="3.4" strokeLinecap="round" />
        <path d="M -9 8 H 9 M -3 -4 V 8 M 3 -4 V 8" stroke="#ffe3ad" strokeOpacity="0.7" strokeWidth="1.8" />
      </g>

      {/* entrance marker */}
      <g transform={`translate(${entryX} ${entryY})`}>
        <circle r="28" fill="#071320" stroke="#d7ecff" strokeOpacity="0.55" strokeWidth="2.4" />
        <path d="M 0 -12 L 11 0 L 0 12 L -11 0 Z" fill="none" stroke="#d7ecff" strokeWidth="2.4" />
        <circle r="3.4" fill="#fff3d6" />
      </g>

      {/* watch-post pins along the route (decorative) */}
      <g>
        {[0.3, 0.58, 0.82].map((t, i) => {
          const p = pathPoint(map, t);
          return (
            <g key={i} transform={`translate(${p.x} ${p.y})`}>
              <circle r="12" fill="#071320" opacity="0.8" />
              <circle r="12" fill="none" stroke={accent} strokeOpacity="0.5" strokeWidth="2" />
              <circle r="2.6" fill="#ffe3ad" />
            </g>
          );
        })}
      </g>

      <rect width="1536" height="864" fill={`url(#${uid}-vignette)`} />
    </svg>
  );
}

/** Cheap point lookup along the map's raw path (piecewise linear, normalised t). */
function pathPoint(map: MapDef, t: number): { x: number; y: number } {
  const pts = map.path;
  if (pts.length === 0) return { x: 0, y: 0 };
  const total = pts.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y)), 0);
  let target = Math.max(0, Math.min(1, t)) * total;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (target <= seg || i === pts.length - 1) {
      const k = seg === 0 ? 0 : Math.min(1, target / seg);
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k };
    }
    target -= seg;
  }
  return pts[pts.length - 1];
}

/* -------------------------------------------------------------------------- */
/* Engraved glyphs for towers, enemies & abilities                             */
/* -------------------------------------------------------------------------- */

export function TowerGlyph({ type, size = 34, className = '' }: { type: TowerType; size?: number; className?: string }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 40 40',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false,
    className: cx('ff-manual-glyph', className),
  };
  switch (type) {
    case 'ranger':
      return (
        <svg {...common}>
          <path d="M 10 7 Q 33 20 10 33" />
          <path d="M 10 7 L 15 20 L 10 33" opacity="0.6" />
          <path d="M 8 24 L 32 14" />
          <path d="M 26 12 L 33 13 L 31 20" />
          <circle cx="10" cy="20" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'mortar':
      return (
        <svg {...common}>
          <path d="M 6 33 H 22" />
          <path d="M 10 32 L 15 25 L 26 12 L 31 17 L 20 30 L 14 34 Z" fill="currentColor" fillOpacity="0.12" />
          <path d="M 23 10 L 32 18" />
          <path d="M 33 7 L 35 12 M 29 7 L 29 3 M 35 15 L 37 19" opacity="0.8" />
          <circle cx="32" cy="8" r="2.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'frost':
      return (
        <svg {...common}>
          <path d="M 20 5 V 35 M 7 12.5 L 33 27.5 M 33 12.5 L 7 27.5" />
          <path d="M 20 10 L 16 7 M 20 10 L 24 7 M 20 30 L 16 33 M 20 30 L 24 33" strokeWidth="1.4" />
          <path d="M 11 17 L 8 16 M 11 17 L 10 14 M 29 23 L 32 24 M 29 23 L 30 26" strokeWidth="1.4" />
          <path d="M 29 17 L 32 16 M 29 17 L 30 14 M 11 23 L 8 24 M 11 23 L 10 26" strokeWidth="1.4" />
          <circle cx="20" cy="20" r="2.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'storm':
      return (
        <svg {...common}>
          <path d="M 23 4 L 11 22 L 19 22 L 15 36 L 30 16 L 21 16 Z" fill="currentColor" fillOpacity="0.16" />
          <path d="M 8 9 L 5 6 M 33 30 L 36 33 M 32 8 L 36 7 M 7 32 L 4 34" opacity="0.7" />
        </svg>
      );
    case 'hex':
      return (
        <svg {...common}>
          <path d="M 20 5 L 32 12 L 32 28 L 20 35 L 8 28 L 8 12 Z" />
          <path d="M 20 12 Q 29 20 20 28 Q 11 20 20 12 Z" />
          <circle cx="20" cy="20" r="3" fill="currentColor" stroke="none" />
          <path d="M 20 5 V 12 M 20 28 V 35 M 8 12 L 14 16 M 32 28 L 26 24" opacity="0.55" />
        </svg>
      );
    case 'ward':
    default:
      return (
        <svg {...common}>
          <path d="M 20 4 L 33 9 V 21 C 33 29 27 34 20 37 C 13 34 7 29 7 21 V 9 Z" fill="currentColor" fillOpacity="0.1" />
          <path d="M 20 10 L 26 17 L 20 28 L 14 17 Z" />
          <path d="M 20 15 V 24 M 17.4 18.2 H 22.6" strokeWidth="1.4" />
          <path d="M 3 14 L 4.6 12.4 M 37 14 L 35.4 12.4 M 3 27 L 4.6 28.6 M 37 27 L 35.4 28.6" opacity="0.65" />
        </svg>
      );
  }
}

const ENEMY_GLYPHS: Record<EnemyType, ReactElement> = {
  thrall: (
    <>
      <path d="M 20 5 V 26" />
      <path d="M 13 13 H 27" />
      <path d="M 20 26 L 15 33 M 20 26 L 25 33" />
      <path d="M 20 17 L 17 20 L 20 23" opacity="0.6" />
    </>
  ),
  ghoul: (
    <>
      <path d="M 9 7 Q 15 17 10 31" />
      <path d="M 19 5 Q 25 17 19 33" />
      <path d="M 29 7 Q 35 17 29 31" />
      <path d="M 9 7 L 6 10 M 29 7 L 32 10" strokeWidth="1.5" opacity="0.7" />
    </>
  ),
  acolyte: (
    <>
      <path d="M 11 8 H 29 Q 28 21 20 24 Q 12 21 11 8 Z" />
      <path d="M 20 24 V 32 M 14 33 H 26" />
      <path d="M 20 11 V 17 M 17 14 H 23" strokeWidth="1.5" />
      <path d="M 8 18 Q 4 22 6 27 M 32 18 Q 36 22 34 27" opacity="0.6" />
    </>
  ),
  golem: (
    <>
      <path d="M 20 5 L 33 13 L 31 28 L 20 36 L 9 28 L 7 13 Z" />
      <path d="M 14 17 H 16.5 M 23.5 17 H 26" strokeWidth="2" />
      <path d="M 13 26 L 18 24 L 20 27 L 24 24 L 28 26" strokeWidth="1.4" opacity="0.7" />
    </>
  ),
  wraith: (
    <>
      <path d="M 20 5 C 10 5 7 15 9 25 L 12 32 L 15 27 L 20 33 L 25 27 L 28 32 L 31 25 C 33 15 30 5 20 5 Z" />
      <path d="M 15 16 H 17.5 M 22.5 16 H 25" strokeWidth="2" />
      <path d="M 20 21 Q 18 24 20 26 Q 22 24 20 21 Z" fill="currentColor" stroke="none" opacity="0.7" />
    </>
  ),
  dreadknight: (
    <>
      <path d="M 10 16 Q 10 6 20 6 Q 30 6 30 16 V 25 L 24 30 V 22 H 16 V 30 L 10 25 Z" />
      <path d="M 14 16 H 26" strokeWidth="1.8" />
      <path d="M 20 6 Q 23 2 29 3" opacity="0.8" />
      <path d="M 20 17 V 22" strokeWidth="1.4" opacity="0.7" />
    </>
  ),
  gravewarden: (
    <>
      <path d="M 10 34 V 18 Q 10 6 20 6 Q 30 6 30 18 V 34" />
      <path d="M 15 34 V 20 Q 15 12 20 12 Q 25 12 25 20 V 34" opacity="0.6" />
      <circle cx="20" cy="21" r="2.8" />
      <path d="M 20 24 V 31" />
    </>
  ),
  boneTyrant: (
    <>
      <path d="M 8 20 V 8 L 14 14 L 20 5 L 26 14 L 32 8 V 20 Z" />
      <path d="M 10 25 L 30 34 M 30 25 L 10 34" strokeWidth="1.6" />
      <circle cx="10" cy="25" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="30" cy="25" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="20" cy="15" r="2" fill="currentColor" stroke="none" />
    </>
  ),
  paleMatriarch: (
    <>
      <path d="M 26 5 C 15 7 8 16 11 26 C 14 34 24 37 32 31 C 23 32 16 25 17 17 C 18 12 21 8 26 5 Z" fill="currentColor" fillOpacity="0.14" />
      <path d="M 26 12 V 18 M 23 15 H 29" strokeWidth="1.5" />
      <circle cx="30" cy="22" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  hollowKing: (
    <>
      <path d="M 8 28 V 9 L 14 16 L 20 5 L 26 16 L 32 9 V 28 Z" />
      <circle cx="20" cy="20" r="3.4" />
      <path d="M 11 32 H 29" />
      <path d="M 14 35 H 26" opacity="0.55" />
    </>
  ),
};

export function EnemyGlyph({ type, size = 32, className = '' }: { type: EnemyType; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={cx('ff-manual-glyph', className)}
    >
      {ENEMY_GLYPHS[type]}
    </svg>
  );
}

export function AbilityGlyph({ id, size = 36, className = '' }: { id: AbilityId; size?: number; className?: string }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 44 44',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false,
    className: cx('ff-manual-glyph', className),
  };
  if (id === 'nova') {
    return (
      <svg {...common}>
        <circle cx="22" cy="22" r="15.5" strokeDasharray="34 8 12 8" opacity="0.65" />
        <path d="M 22 7 V 37 M 9 14.5 L 35 29.5 M 35 14.5 L 9 29.5" />
        <path d="M 22 11 L 19 14 L 22 17 L 25 14 Z" fill="currentColor" stroke="none" />
        <path d="M 16 20 L 13 19 M 16 20 L 15 17 M 28 24 L 31 25 M 28 24 L 29 27" strokeWidth="1.4" />
        <circle cx="22" cy="22" r="3.2" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === 'starfall') {
    return (
      <svg {...common}>
        <path d="M 27 7 L 30 15 L 38 16 L 32 21.5 L 33.6 29.5 L 27 25 L 20 29.5 L 22 21.5 L 16 16 L 24 15 Z" fill="currentColor" fillOpacity="0.16" />
        <path d="M 12 13 L 7 11 M 10 21 L 4 21 M 13 29 L 8 33 M 18 35 L 17 39" opacity="0.75" />
        <circle cx="7" cy="30" r="1.6" fill="currentColor" stroke="none" />
        <circle cx="15" cy="8" r="1.3" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M 14 8 V 37" strokeWidth="2.4" />
      <path d="M 14 10 C 22 6 28 12 36 8 L 32 17 L 36 25 C 28 27 22 22 14 26 Z" fill="currentColor" fillOpacity="0.16" />
      <path d="M 20 16 L 22 19 L 20 22 L 18 19 Z" fill="currentColor" stroke="none" />
      <path d="M 6 11 L 3 9 M 7 20 L 3 20 M 6 29 L 3 31" opacity="0.7" />
      <path d="M 6 38 H 22" opacity="0.6" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Grade seal                                                                  */
/* -------------------------------------------------------------------------- */

export type SealTone = 'gold' | 'silver' | 'violet';

export interface GradeSealProps {
  grade: string;
  tone?: SealTone;
  label?: string;
  className?: string;
}

export function GradeSeal({ grade, tone = 'gold', label = 'Grade', className = '' }: GradeSealProps) {
  const raw = useId();
  const uid = `ffg${raw.replace(/[^a-zA-Z0-9]/g, '')}`;
  const ticks = useMemo(() => Array.from({ length: 48 }, (_, i) => i), []);
  const shown = (grade || '—').toUpperCase().slice(0, 3);
  return (
    <div
      className={cx('ff-results-seal', `ff-results-seal--${tone}`, className)}
      role="img"
      aria-label={`${label}: ${shown}`}
    >
      <svg viewBox="0 0 220 220" aria-hidden="true" focusable="false">
        <defs>
          <radialGradient id={`${uid}-fill`} cx="0.5" cy="0.42" r="0.62">
            <stop offset="0" stopColor="#1a2c44" stopOpacity="0.96" />
            <stop offset="0.62" stopColor="#0a1524" stopOpacity="0.97" />
            <stop offset="1" stopColor="#04090f" stopOpacity="0.98" />
          </radialGradient>
          <linearGradient id={`${uid}-ring`} x1="0" y1="0" x2="220" y2="220" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.95" />
            <stop offset="0.5" stopColor="currentColor" stopOpacity="0.45" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0.9" />
          </linearGradient>
          <radialGradient id={`${uid}-halo`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0.55" stopColor="currentColor" stopOpacity="0.28" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="110" cy="110" r="110" fill={`url(#${uid}-halo)`} className="ff-results-seal-halo" />

        {/* compass rays behind the seal */}
        <g stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.1">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line key={deg} x1="110" y1="8" x2="110" y2="24" transform={`rotate(${deg} 110 110)`} />
          ))}
        </g>

        <circle cx="110" cy="110" r="96" fill={`url(#${uid}-fill)`} stroke={`url(#${uid}-ring)`} strokeWidth="1.8" />
        <circle cx="110" cy="110" r="101" fill="none" stroke="currentColor" strokeOpacity="0.32" strokeWidth="1.2" strokeDasharray="2 7" />
        <circle cx="110" cy="110" r="84" fill="none" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.2" />

        {/* fine tick ring */}
        <g stroke="currentColor" strokeLinecap="round">
          {ticks.map((i) => {
            const major = i % 6 === 0;
            return (
              <line
                key={i}
                x1="110"
                y1={major ? 13 : 15}
                x2="110"
                y2={major ? 21 : 18}
                strokeOpacity={major ? 0.8 : 0.4}
                strokeWidth={major ? 1.6 : 1}
                transform={`rotate(${i * 7.5} 110 110)`}
              />
            );
          })}
        </g>

        {/* interwoven compass star */}
        <g stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.1" fill="none">
          <path d="M 110 30 L 120 94 L 190 110 L 120 126 L 110 190 L 100 126 L 30 110 L 100 94 Z" />
          <path d="M 54 54 L 103 103 L 166 166 M 166 54 L 117 103 L 54 166" opacity="0.6" />
        </g>
        <g fill="currentColor">
          {[0, 90, 180, 270].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 110 110)`}>
              <path d="M 110 23 L 116 31 L 110 39 L 104 31 Z" />
              <circle cx="110" cy="31" r="2" fill="#08121f" />
            </g>
          ))}
        </g>

        <circle cx="110" cy="110" r="72" fill="none" stroke="currentColor" strokeOpacity="0.34" strokeWidth="1" />
      </svg>
      <span className="ff-results-seal-grade" aria-hidden="true">
        {shown}
      </span>
    </div>
  );
}
