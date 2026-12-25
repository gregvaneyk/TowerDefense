/**
 * Frostfall — original in-game sigils.
 *
 * Every tower family, enemy, boss, ability and the Frostfall crest is drawn here
 * as bespoke SVG: engraved outer frames, layered fills, restrained glow and
 * hand-placed linework. No external images or icon-font art is used.
 *
 * All sigils are decorative by default (`aria-hidden`). Pass `title` to give one
 * an accessible image role and label when it stands alone without a text label.
 */
import { useId } from 'react';
import { ABILITIES, ENEMIES, TOWERS } from '../game/data';
import type { AbilityId, EnemyType, TowerType } from '../game/types';

const GOLD = '#f4c978';
const GOLD_LIGHT = '#ffe9b8';
const ICE = '#c1efff';

export interface SigilProps {
  /** Rendered square size in px (default 48). */
  size?: number | string;
  className?: string;
  /** Accessible label. Omit when adjacent text already names the subject. */
  title?: string;
  /** Override the subject's signature colour. */
  color?: string;
}

export interface TowerSigilProps extends SigilProps {
  type: TowerType;
}

export interface EnemySigilProps extends SigilProps {
  type: EnemyType;
}

export interface AbilitySigilProps extends SigilProps {
  type: AbilityId;
}

type ArtProps = { uid: string; accent: string };

function cleanId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

function a11y(title?: string) {
  return title
    ? ({ role: 'img' as const, 'aria-label': title } as const)
    : ({ 'aria-hidden': true as const } as const);
}

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/** Build an n-pointed star polygon around (cx, cy). */
function starPath(
  cx: number,
  cy: number,
  points: number,
  outer: number,
  inner: number,
  rotation = -Math.PI / 2,
): string {
  const coords: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rotation + (i * Math.PI) / points;
    coords.push(`${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return `M${coords.join(' L')} Z`;
}

/** Polar helper: 0° points straight up, clockwise. */
function polar(cx: number, cy: number, radius: number, degrees: number): [number, number] {
  const a = ((degrees - 90) * Math.PI) / 180;
  return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius];
}

/* ------------------------------------------------------------------ */
/* Shared gradient library                                             */
/* ------------------------------------------------------------------ */

function CoreDefs({ uid, accent }: { uid: string; accent: string }) {
  return (
    <defs>
      <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="0.8" y2="1">
        <stop offset="0" stopColor="#1c2c47" />
        <stop offset="0.48" stopColor="#0e1a2e" />
        <stop offset="1" stopColor="#050a14" />
      </linearGradient>
      <radialGradient id={`${uid}-glow`} cx="50%" cy="42%" r="62%">
        <stop offset="0" stopColor={accent} stopOpacity="0.42" />
        <stop offset="0.58" stopColor={accent} stopOpacity="0.13" />
        <stop offset="1" stopColor={accent} stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`${uid}-gold`} x1="0" y1="0" x2="0.65" y2="1">
        <stop offset="0" stopColor="#fff1c9" />
        <stop offset="0.42" stopColor="#f4c978" />
        <stop offset="0.78" stopColor="#b98235" />
        <stop offset="1" stopColor="#6d4a1c" />
      </linearGradient>
      <linearGradient id={`${uid}-steel`} x1="0" y1="0" x2="0.8" y2="1">
        <stop offset="0" stopColor="#e3eefb" />
        <stop offset="0.35" stopColor="#8ea4be" />
        <stop offset="0.7" stopColor="#44566f" />
        <stop offset="1" stopColor="#1a263a" />
      </linearGradient>
      <linearGradient id={`${uid}-ice`} x1="0.1" y1="0" x2="0.85" y2="1">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="0.32" stopColor="#c9f3ff" />
        <stop offset="0.7" stopColor="#72d5fb" />
        <stop offset="1" stopColor="#1a7ca8" />
      </linearGradient>
      <linearGradient id={`${uid}-accent`} x1="0" y1="0" x2="0.95" y2="1">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.96" />
        <stop offset="0.35" stopColor={accent} />
        <stop offset="1" stopColor={accent} stopOpacity="0.62" />
      </linearGradient>
      <linearGradient id={`${uid}-dark`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#1a2438" />
        <stop offset="1" stopColor="#050810" />
      </linearGradient>
    </defs>
  );
}

/* ------------------------------------------------------------------ */
/* Tower crests                                                        */
/* ------------------------------------------------------------------ */

const SHIELD_OUTER =
  'M32 2.5 L56.5 9.5 V31.5 C56.5 44.5 46.5 54 32 61.5 C17.5 54 7.5 44.5 7.5 31.5 V9.5 Z';
const SHIELD_INNER =
  'M32 6.8 L52.8 12.4 V31.3 C52.8 42.2 44.4 50.2 32 56.6 C19.6 50.2 11.2 42.2 11.2 31.3 V12.4 Z';
const SHIELD_ART =
  'M32 9 L51.2 14 V31.2 C51.2 41.2 43.4 48.6 32 54.3 C20.6 48.6 12.8 41.2 12.8 31.2 V14 Z';

function TowerFrame({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <clipPath id={`${uid}-clip`}>
          <path d={SHIELD_ART} />
        </clipPath>
      </defs>
      {/* little crest wings */}
      <path d="M7.6 20.6 L3.4 17.4 L4.6 24 Z" fill={GOLD} opacity="0.55" />
      <path d="M56.4 20.6 L60.6 17.4 L59.4 24 Z" fill={GOLD} opacity="0.55" />
      <path d={SHIELD_OUTER} fill={`url(#${uid}-bg)`} stroke="#c9a15b" strokeWidth="1.3" />
      <path d={SHIELD_INNER} fill="none" stroke={accent} strokeOpacity="0.4" strokeWidth="0.9" />
      <circle cx="32" cy="31" r="23.5" fill={`url(#${uid}-glow)`} />
      <path
        d="M32 0.9 L35.3 4.4 L32 7.9 L28.7 4.4 Z"
        fill={`url(#${uid}-gold)`}
        stroke="#fff1c9"
        strokeOpacity="0.5"
        strokeWidth="0.5"
      />
      <circle cx="15.4" cy="15.4" r="1.05" fill={GOLD} opacity="0.85" />
      <circle cx="48.6" cy="15.4" r="1.05" fill={GOLD} opacity="0.85" />
    </g>
  );
}

function TowerSheen({ uid }: { uid: string }) {
  return (
    <g pointerEvents="none">
      <path d={SHIELD_ART} fill="none" stroke="#ffffff" strokeOpacity="0.1" strokeWidth="0.8" />
      <path
        d="M15.4 16.2 L32 11.6 L48.6 16.2"
        fill="none"
        stroke={`url(#${uid}-ice)`}
        strokeOpacity="0.25"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
    </g>
  );
}

function RangerArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-feather`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f2ffe9" />
          <stop offset="0.55" stopColor={accent} />
          <stop offset="1" stopColor="#3c8d64" />
        </linearGradient>
      </defs>
      {/* crescent moon & stars */}
      <path
        d="M21.6 13.2 C14.4 16.6 12.6 25.8 17.2 31.8 C19.2 34.4 21.8 35.6 24.6 35.8 C19.8 32.4 18.8 26.2 22.2 21.5 C24 19 27 17.2 30.2 17.1 C27.4 15 24.2 13.6 21.6 13.2 Z"
        fill="#e9f7df"
        opacity="0.55"
      />
      <path d="M42.8 12.6 l1 2.3 2.3 1 -2.3 1 -1 2.3 -1-2.3 -2.3-1 2.3-1 z" fill={GOLD_LIGHT} opacity="0.9" />
      <circle cx="22" cy="45.2" r="1" fill={GOLD} opacity="0.8" />
      {/* bow */}
      <path
        d="M22 44 C10.5 38.5 12 17.5 43 14"
        fill="none"
        stroke={`url(#${uid}-accent)`}
        strokeWidth="2.7"
        strokeLinecap="round"
      />
      <path
        d="M22 44 C10.5 38.5 12 17.5 43 14"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.25"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      <path d="M22 44 L43 14" stroke={GOLD_LIGHT} strokeWidth="0.85" opacity="0.8" />
      {/* arrow */}
      <path d="M18.5 47 L46.6 16.4" stroke={GOLD_LIGHT} strokeWidth="1.9" strokeLinecap="round" />
      <path d="M50 12.8 L43.2 15.8 L46.4 20.1 Z" fill={`url(#${uid}-gold)`} stroke="#fff1c9" strokeOpacity="0.5" strokeWidth="0.5" />
      <path d="M44.8 16.8 L47 18.4" stroke="#7d571f" strokeWidth="0.8" />
      {/* fletching */}
      <path d="M22 43.6 C19.2 39.4 16.6 38.2 14.4 38.2 C15.6 41.4 17.6 43.8 20.6 45.2 Z" fill={`url(#${uid}-feather)`} />
      <path d="M21 45.6 C16.8 48.6 15.6 50.6 15.6 52.8 C18.6 51.8 21.4 49.4 23.4 46.6 Z" fill={`url(#${uid}-feather)`} opacity="0.82" />
      {/* pine sprig */}
      <path
        d="M35 48.8 C38.6 45.4 41.8 42.8 45.6 41.3 M40.2 44.5 C40.8 41.6 42.4 39.8 44.6 38.6 M45.6 45.8 C47.8 45.2 49.2 43.8 50 42 M25.6 50.6 C23.8 48.2 21.8 46.6 19.6 45.8"
        fill="none"
        stroke={GOLD}
        strokeOpacity="0.72"
        strokeWidth="1.05"
        strokeLinecap="round"
      />
      <circle cx="46.4" cy="40.8" r="0.9" fill={GOLD_LIGHT} opacity="0.8" />
    </g>
  );
}

function MortarArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-iron`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#8893a4" />
          <stop offset="0.3" stopColor="#4d5a6e" />
          <stop offset="0.75" stopColor="#273246" />
          <stop offset="1" stopColor="#0d1420" />
        </linearGradient>
        <linearGradient id={`${uid}-fire`} x1="0.2" y1="0.8" x2="0.8" y2="0.1">
          <stop offset="0" stopColor="#ff7a45" />
          <stop offset="0.5" stopColor="#ffb36b" />
          <stop offset="1" stopColor="#fff3c4" />
        </linearGradient>
      </defs>
      {/* smoke & sparks */}
      <circle cx="37.6" cy="12.4" r="2.2" fill="#c7d3e0" opacity="0.2" />
      <circle cx="34.4" cy="9.8" r="1.5" fill="#c7d3e0" opacity="0.16" />
      <circle cx="41.4" cy="9.2" r="1.2" fill="#ffd58d" opacity="0.8" />
      <circle cx="52" cy="25.2" r="1" fill="#ffd58d" opacity="0.8" />
      <circle cx="37.2" cy="18" r="0.9" fill="#ffb36b" opacity="0.8" />
      {/* flaming shell at the muzzle */}
      <path
        d="M46.6 8.2 C48 12.4 51.4 12.4 53.2 13.6 C51.2 15.8 52 19 49.2 21.6 C48 19.2 45.2 19.4 43.2 17.2 C44.8 14.8 44.2 12 46.6 8.2 Z"
        fill={`url(#${uid}-fire)`}
      />
      <path d="M46.8 12.4 C47.8 14.8 49.2 15.8 48 18.4 C46.4 17.2 45.2 15.4 45.4 13 Z" fill="#fff6d6" opacity="0.95" />
      {/* barrel, angled up-right */}
      <g transform="rotate(-38 32 35)">
        <rect x="20" y="27.4" width="28" height="12.6" rx="3.4" fill={`url(#${uid}-iron)`} stroke="#dce8f8" strokeOpacity="0.35" strokeWidth="0.8" />
        <rect x="24.2" y="26.6" width="2.6" height="14.2" rx="1.1" fill={`url(#${uid}-gold)`} />
        <rect x="35.4" y="26.6" width="2.6" height="14.2" rx="1.1" fill={`url(#${uid}-gold)`} />
        <rect x="44.6" y="25.2" width="4.4" height="17" rx="1.9" fill={`url(#${uid}-gold)`} stroke="#6d4a1c" strokeWidth="0.6" />
        <ellipse cx="48.4" cy="33.7" rx="2" ry="6" fill="#ffb36b" />
        <ellipse cx="48.5" cy="33.7" rx="1.05" ry="3.6" fill="#fff6d6" />
        <path d="M22 30.2 H43" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M30.4 28.6 L30.4 39" stroke="#0b1220" strokeOpacity="0.5" strokeWidth="0.9" />
      </g>
      {/* cradle & base */}
      <path d="M22.6 38.2 L32 34.8 L42.4 38.6 L40.8 43 L23 43 Z" fill="#1b2638" stroke="#c9a15b" strokeOpacity="0.35" strokeWidth="0.8" />
      <path d="M21 44.8 H43 L46.4 50.4 H17.6 Z" fill={`url(#${uid}-iron)`} stroke="#dce8f8" strokeOpacity="0.25" strokeWidth="0.8" />
      <rect x="23.4" y="41.4" width="17.2" height="4.2" rx="1.4" fill="#2d3a4e" stroke={GOLD} strokeOpacity="0.5" strokeWidth="0.6" />
      <circle cx="20.6" cy="47.4" r="1.15" fill={GOLD} />
      <circle cx="43.4" cy="47.4" r="1.15" fill={GOLD} />
      <path d="M32 46 L33.4 48 L32 50 L30.6 48 Z" fill={GOLD_LIGHT} opacity="0.9" />
      <path d="M26.4 45 H37.6" stroke="#0a0f18" strokeOpacity="0.6" strokeWidth="0.9" />
      {/* side ember sparks */}
      <path d="M16.6 27.8 l0.9 1.8 -0.9 1.8 -0.9-1.8 z" fill="#ffb36b" opacity="0.8" />
    </g>
  );
}

function FrostArt({ uid, accent }: ArtProps) {
  const flake = [0, 60, 120];
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-crystal`} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.28" stopColor="#d8f6ff" />
          <stop offset="0.6" stopColor={accent} />
          <stop offset="0.86" stopColor="#3ab5e5" />
          <stop offset="1" stopColor="#12648a" />
        </linearGradient>
      </defs>
      {/* snowflake arms behind the spire */}
      <g stroke={ICE} strokeOpacity="0.42" strokeWidth="1" strokeLinecap="round">
        {flake.map((deg) => {
          const [x1, y1] = polar(32, 31, 5, deg);
          const [x2, y2] = polar(32, 31, 19.5, deg + 180);
          const [bx, by] = polar(32, 31, 13, deg + 180);
          const [b1x, b1y] = polar(32, 31, 17, deg + 180 - 28);
          const [b2x, b2y] = polar(32, 31, 17, deg + 180 + 28);
          return (
            <g key={deg}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} />
              <line x1={bx} y1={by} x2={b1x} y2={b1y} />
              <line x1={bx} y1={by} x2={b2x} y2={b2y} />
            </g>
          );
        })}
      </g>
      {/* side shards */}
      <path d="M21.4 19.4 L27 25.8 L25.2 42.4 L19.4 34 Z" fill={`url(#${uid}-crystal)`} stroke="#f3fdff" strokeOpacity="0.55" strokeWidth="0.7" />
      <path d="M42.6 19.4 L37 25.8 L38.8 42.4 L44.6 34 Z" fill={`url(#${uid}-crystal)`} stroke="#f3fdff" strokeOpacity="0.55" strokeWidth="0.7" />
      <path d="M15.6 30.6 L19.6 34 L18.2 43.2 L14.8 38.2 Z" fill={`url(#${uid}-crystal)`} opacity="0.75" />
      <path d="M48.4 30.6 L44.4 34 L45.8 43.2 L49.2 38.2 Z" fill={`url(#${uid}-crystal)`} opacity="0.75" />
      {/* central spire */}
      <path
        d="M32 8.4 L37.6 23.4 L35.4 45.6 L32 53 L28.6 45.6 L26.4 23.4 Z"
        fill={`url(#${uid}-crystal)`}
        stroke="#f3fdff"
        strokeOpacity="0.8"
        strokeWidth="0.9"
      />
      <path d="M32 8.4 L26.4 23.4 L28.6 45.6 L32 53 Z" fill="#ffffff" opacity="0.12" />
      <path d="M32 8.4 L37.6 23.4 L35.4 45.6 L32 53 Z" fill="#0a3f5c" opacity="0.22" />
      <path d="M32 12.4 L32 48.2" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="0.8" />
      <path d="M28.8 24 L32 17.4 L35.2 24" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="0.8" strokeLinecap="round" />
      {/* crown shard */}
      <path d="M32 4.6 L35.4 9.4 L32 14.2 L28.6 9.4 Z" fill="#f5fdff" stroke="#72d5fb" strokeWidth="0.7" />
      <circle cx="32" cy="9.4" r="3.4" fill="#a5e8ff" opacity="0.35" />
      {/* frost curls & motes */}
      <path d="M16.8 47.4 C23.6 51.8 40.4 51.8 47.2 47.4" fill="none" stroke={ICE} strokeOpacity="0.55" strokeWidth="1" strokeLinecap="round" />
      <path d="M20.4 50.2 C25.8 53 38.2 53 43.6 50.2" fill="none" stroke="#72d5fb" strokeOpacity="0.35" strokeWidth="0.8" strokeLinecap="round" />
      <g fill="#e3f7ff">
        <circle cx="16.8" cy="23.2" r="1" opacity="0.8" />
        <circle cx="48.6" cy="22.2" r="0.8" opacity="0.65" />
        <circle cx="47.4" cy="46.2" r="0.9" opacity="0.7" />
        <circle cx="17.4" cy="44.4" r="0.8" opacity="0.6" />
        <path d="M45 25 l0.8 1.8 1.8 0.8 -1.8 0.8 -0.8 1.8 -0.8-1.8 -1.8-0.8 1.8-0.8 z" fill={GOLD_LIGHT} opacity="0.85" />
      </g>
    </g>
  );
}

function StormArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-bolt`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor="#d6e8ff" />
          <stop offset="1" stopColor={accent} />
        </linearGradient>
        <linearGradient id={`${uid}-rod`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1a263a" />
          <stop offset="0.35" stopColor="#8ea4be" />
          <stop offset="0.65" stopColor="#44566f" />
          <stop offset="1" stopColor="#131e30" />
        </linearGradient>
      </defs>
      {/* storm rings */}
      <circle cx="32" cy="32" r="19.6" fill="none" stroke={accent} strokeOpacity="0.25" strokeWidth="0.9" strokeDasharray="2.4 5" />
      <circle cx="32" cy="32" r="16" fill="none" stroke={accent} strokeOpacity="0.16" strokeWidth="0.8" strokeDasharray="1.2 4.6" transform="rotate(18 32 32)" />
      <path d="M17.2 21.6 l3 3.4 -2 3.8 3.6 2.2" fill="none" stroke={accent} strokeOpacity="0.6" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M46.4 39.6 l-3 3.4 2 3.8 -3.6 2.2" fill="none" stroke={accent} strokeOpacity="0.5" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* base */}
      <path d="M24.2 50.8 H39.8 L43 47.6 H21 Z" fill={`url(#${uid}-rod)`} stroke={GOLD} strokeOpacity="0.5" strokeWidth="0.7" />
      <path d="M26.4 44.6 H37.6 L36.2 41.4 H27.8 Z" fill="#263349" stroke={GOLD} strokeOpacity="0.45" strokeWidth="0.7" />
      {/* spire / rod */}
      <path d="M29.2 42.8 H34.8 L34.2 24.8 H29.8 Z" fill={`url(#${uid}-rod)`} stroke="#dbe8f8" strokeOpacity="0.3" strokeWidth="0.7" />
      <rect x="28.4" y="37.2" width="7.2" height="2.2" rx="0.8" fill={`url(#${uid}-gold)`} />
      <rect x="28.8" y="29.4" width="6.4" height="2" rx="0.8" fill={`url(#${uid}-gold)`} />
      {/* crystal finial */}
      <path d="M32 7.2 L38.4 17.4 L32 24.6 L25.6 17.4 Z" fill={`url(#${uid}-ice)`} stroke="#f3fdff" strokeOpacity="0.8" strokeWidth="0.8" />
      <path d="M32 7.2 L32 24.6 L25.6 17.4 Z" fill="#ffffff" opacity="0.2" />
      <circle cx="32" cy="17.2" r="6.8" fill={accent} opacity="0.28" />
      {/* main lightning zigzag */}
      <path d="M46 10 L33 26 L40 27 L25 48.4" fill="none" stroke="#9ecbff" strokeOpacity="0.4" strokeWidth="6.4" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M46 10 L33 26 L40 27 L25 48.4" fill="none" stroke={`url(#${uid}-bolt)`} strokeWidth="2.7" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M46 10 L33 26 L40 27 L25 48.4" fill="none" stroke="#ffffff" strokeWidth="0.9" strokeLinejoin="round" strokeLinecap="round" opacity="0.9" />
      {/* forks & sparks */}
      <path d="M39 27 L45.8 33.6 L42.8 34.4 L47.2 40.4" fill="none" stroke={accent} strokeOpacity="0.75" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M33 26 L26 22.6 L29 21.4 L23 16" fill="none" stroke={accent} strokeOpacity="0.68" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      <g fill="#e8f4ff">
        <circle cx="20.2" cy="29.6" r="1" opacity="0.85" />
        <circle cx="45.4" cy="17.6" r="0.9" opacity="0.8" />
        <circle cx="49.2" cy="29.4" r="1.1" opacity="0.8" />
        <circle cx="21.8" cy="40.4" r="0.8" opacity="0.65" />
      </g>
      <path d="M43 11.6 L45.2 9.4 M47.4 12.6 L50.2 11.4" stroke={GOLD_LIGHT} strokeWidth="1" strokeLinecap="round" opacity="0.8" />
    </g>
  );
}

function HexArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-hood`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#4b3379" />
          <stop offset="0.55" stopColor="#241743" />
          <stop offset="1" stopColor="#0b0718" />
        </linearGradient>
        <linearGradient id={`${uid}-mask`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#f5ecff" />
          <stop offset="0.5" stopColor="#cab4ee" />
          <stop offset="1" stopColor="#6d5493" />
        </linearGradient>
        <linearGradient id={`${uid}-horn`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#5c427f" />
          <stop offset="0.55" stopColor="#c7a4ff" />
          <stop offset="1" stopColor="#fff3dd" />
        </linearGradient>
      </defs>
      {/* occult wisps */}
      <path d="M15.6 38.6 C13.2 33.2 15.2 28.4 18.6 25.4" fill="none" stroke={accent} strokeOpacity="0.45" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M48.4 38.6 C50.8 33.2 48.8 28.4 45.4 25.4" fill="none" stroke={accent} strokeOpacity="0.45" strokeWidth="1.1" strokeLinecap="round" />
      <circle cx="14.8" cy="42.6" r="1.2" fill={accent} opacity="0.75" />
      <circle cx="49.2" cy="42.6" r="1.2" fill={accent} opacity="0.75" />
      <path d="M17.4 22.6 l1 2.2 2.2 1 -2.2 1 -1 2.2 -1-2.2 -2.2-1 2.2-1 z" fill={accent} opacity="0.6" />
      {/* horns */}
      <path d="M25.2 19.4 C20.4 18.2 16.8 15.4 15 11.4 C19.6 12.8 24.8 14.2 29.4 16.8 Z" fill={`url(#${uid}-horn)`} stroke="#e8d8ff" strokeOpacity="0.4" strokeWidth="0.7" />
      <path d="M38.8 19.4 C43.6 18.2 47.2 15.4 49 11.4 C44.4 12.8 39.2 14.2 34.6 16.8 Z" fill={`url(#${uid}-horn)`} stroke="#e8d8ff" strokeOpacity="0.4" strokeWidth="0.7" />
      {/* hood */}
      <path
        d="M32 11.6 C22.8 11.6 17.8 18 18.4 27 C18.9 34 22 40 25.4 46.4 L38.6 46.4 C42 40 45.1 34 45.6 27 C46.2 18 41.2 11.6 32 11.6 Z"
        fill={`url(#${uid}-hood)`}
        stroke={accent}
        strokeOpacity="0.55"
        strokeWidth="0.9"
      />
      <path d="M32 13.4 C24.4 13.4 20.4 19 20.8 26.6 C21.2 32.8 23.8 38 26.6 43.4" fill="none" stroke="#e8d8ff" strokeOpacity="0.22" strokeWidth="0.9" />
      {/* mask / face */}
      <path
        d="M32 19.6 C26 19.6 23.4 24.6 24.2 30.4 C25 36.8 28.2 41.2 32 42.4 C35.8 41.2 39 36.8 39.8 30.4 C40.6 24.6 38 19.6 32 19.6 Z"
        fill={`url(#${uid}-mask)`}
        stroke="#3b2a59"
        strokeWidth="0.8"
      />
      {/* brow / eye sockets */}
      <path d="M25.6 28.8 C27.4 27.2 30 27.4 31.2 29.2 C29.8 31.2 27.2 31.4 25.8 29.4 Z" fill="#150d28" />
      <path d="M38.4 28.8 C36.6 27.2 34 27.4 32.8 29.2 C34.2 31.2 36.8 31.4 38.2 29.4 Z" fill="#150d28" />
      <circle cx="28.7" cy="29.4" r="1.15" fill="#e6d6ff" />
      <circle cx="35.3" cy="29.4" r="1.15" fill="#e6d6ff" />
      <circle cx="28.7" cy="29.4" r="2.8" fill={accent} opacity="0.4" />
      <circle cx="35.3" cy="29.4" r="2.8" fill={accent} opacity="0.4" />
      {/* third eye */}
      <path d="M32 20.8 L34 23.6 L32 26.4 L30 23.6 Z" fill="#1c1033" stroke="#e6d6ff" strokeOpacity="0.7" strokeWidth="0.6" />
      <path d="M32 22 L33.1 23.6 L32 25.2 L30.9 23.6 Z" fill={accent} />
      <circle cx="32" cy="23.6" r="3.8" fill={accent} opacity="0.22" />
      {/* nose / mouth */}
      <path d="M32 29.4 L30.8 34.2 L33 34.6" fill="none" stroke="#493468" strokeWidth="0.9" strokeLinecap="round" />
      <path d="M28.2 37.4 Q32 39.2 35.8 37.4" fill="none" stroke="#2d1f47" strokeWidth="1" strokeLinecap="round" />
      <g stroke="#2d1f47" strokeWidth="0.7">
        <path d="M29.4 36.8 V39.2" />
        <path d="M32 37.2 V39.8" />
        <path d="M34.6 36.8 V39.2" />
      </g>
      {/* charm beneath the chin */}
      <path d="M32 42.4 V46" stroke={GOLD} strokeWidth="0.9" />
      <path d="M32 45.6 L34.6 48.8 L32 52.2 L29.4 48.8 Z" fill={accent} stroke="#f5ecff" strokeOpacity="0.55" strokeWidth="0.6" />
      <path d="M32 47.6 L33.2 48.8 L32 50.2 L30.8 48.8 Z" fill="#fff" opacity="0.8" />
      <g fill={accent} opacity="0.7">
        <circle cx="21.2" cy="45.8" r="1" />
        <circle cx="42.8" cy="45.8" r="1" />
      </g>
    </g>
  );
}

function WardArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-stone`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#8a7449" />
          <stop offset="0.45" stopColor="#4d402c" />
          <stop offset="1" stopColor="#1c1b1d" />
        </linearGradient>
        <linearGradient id={`${uid}-rune`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#fffbe8" />
          <stop offset="0.45" stopColor="#ffe3ad" />
          <stop offset="1" stopColor="#f4c978" />
        </linearGradient>
      </defs>
      {/* halo and rays */}
      <circle cx="32" cy="29" r="19.2" fill="none" stroke={accent} strokeOpacity="0.25" strokeWidth="0.8" strokeDasharray="1.6 3" />
      <circle cx="32" cy="29" r="15" fill="none" stroke={GOLD} strokeOpacity="0.5" strokeWidth="0.9" />
      <g stroke={GOLD} strokeOpacity="0.65" strokeWidth="1.05" strokeLinecap="round">
        {Array.from({ length: 8 }).map((_, i) => {
          const deg = i * 45 + 22.5;
          const [x1, y1] = polar(32, 29, 16.6, deg);
          const [x2, y2] = polar(32, 29, i % 2 === 0 ? 21 : 19.6, deg);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />;
        })}
      </g>
      {/* flanking candle pillars */}
      <g>
        <path d="M17.6 47.6 V38.6 L20.2 35.8 L22.8 38.6 V47.6 Z" fill="#2b241a" stroke={GOLD} strokeOpacity="0.45" strokeWidth="0.7" />
        <path d="M20.2 31.2 C18.8 33.4 18.8 35 20.2 36.4 C21.6 35 21.6 33.4 20.2 31.2 Z" fill="#fff3c4" />
        <circle cx="20.2" cy="34.4" r="4.4" fill="#ffd58d" opacity="0.32" />
        <path d="M46.4 47.6 V38.6 L43.8 35.8 L41.2 38.6 V47.6 Z" fill="#2b241a" stroke={GOLD} strokeOpacity="0.45" strokeWidth="0.7" />
        <path d="M43.8 31.2 C42.4 33.4 42.4 35 43.8 36.4 C45.2 35 45.2 33.4 43.8 31.2 Z" fill="#fff3c4" />
        <circle cx="43.8" cy="34.4" r="4.4" fill="#ffd58d" opacity="0.32" />
      </g>
      {/* rune stone */}
      <path
        d="M32 14 L40.8 20.6 L42.8 34.6 L38.4 47.2 L25.6 47.2 L21.2 34.6 L23.2 20.6 Z"
        fill={`url(#${uid}-stone)`}
        stroke={GOLD}
        strokeOpacity="0.8"
        strokeWidth="1.1"
      />
      <path
        d="M32 17 L38.4 22.2 L40 34.2 L36.4 44.6 L27.6 44.6 L24 34.2 L25.6 22.2 Z"
        fill="none"
        stroke="#ffe3ad"
        strokeOpacity="0.35"
        strokeWidth="0.7"
      />
      {/* crown gem */}
      <path d="M32 7 L35.4 11.4 L32 15.8 L28.6 11.4 Z" fill={`url(#${uid}-rune)`} stroke="#fffbe8" strokeOpacity="0.7" strokeWidth="0.6" />
      <circle cx="32" cy="11.4" r="5.4" fill="#ffd58d" opacity="0.28" />
      {/* the standing rune */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <g stroke="#ffd58d" strokeOpacity="0.35" strokeWidth="5.4">
          <path d="M32 22.4 V42.2 M32 31.4 L26.6 23.8 M32 31.4 L37.4 23.8 M32 34.2 L27.4 40.6 M32 34.2 L36.6 40.6" />
        </g>
        <g stroke={`url(#${uid}-rune)`} strokeWidth="2.5">
          <path d="M32 22.4 V42.2" />
          <path d="M32 31.4 L26.6 23.8" />
          <path d="M32 31.4 L37.4 23.8" />
          <path d="M32 34.2 L27.4 40.6" />
          <path d="M32 34.2 L36.6 40.6" />
        </g>
        <path d="M27.6 29.8 L36.4 29.8" stroke="#fffbe8" strokeWidth="1.8" />
      </g>
      <circle cx="32" cy="22.4" r="1.7" fill="#fffbe8" />
      {/* plinth */}
      <path d="M21.4 47.4 H42.6 L45.6 51.4 H18.4 Z" fill="#221d18" stroke={GOLD} strokeOpacity="0.55" strokeWidth="0.8" />
      <path d="M27 49.4 H37" stroke={GOLD_LIGHT} strokeOpacity="0.6" strokeWidth="0.9" />
      {/* sparkles */}
      <g fill="#fff3c4">
        <path d="M15.8 20.4 l0.9 2 2 0.9 -2 0.9 -0.9 2 -0.9-2 -2-0.9 2-0.9 z" opacity="0.8" />
        <path d="M48.6 25.8 l0.7 1.5 1.5 0.7 -1.5 0.7 -0.7 1.5 -0.7-1.5 -1.5-0.7 1.5-0.7 z" opacity="0.65" />
        <circle cx="49.6" cy="44.8" r="0.9" opacity="0.7" />
        <circle cx="15.2" cy="41.6" r="0.8" opacity="0.6" />
      </g>
    </g>
  );
}

function renderTowerArt(type: TowerType, uid: string, accent: string) {
  switch (type) {
    case 'ranger':
      return <RangerArt uid={uid} accent={accent} />;
    case 'mortar':
      return <MortarArt uid={uid} accent={accent} />;
    case 'frost':
      return <FrostArt uid={uid} accent={accent} />;
    case 'storm':
      return <StormArt uid={uid} accent={accent} />;
    case 'hex':
      return <HexArt uid={uid} accent={accent} />;
    case 'ward':
      return <WardArt uid={uid} accent={accent} />;
  }
}

export function TowerSigil({ type, size = 48, className, title, color }: TowerSigilProps) {
  const uid = `t${cleanId(useId())}`;
  const accent = color ?? TOWERS[type].color;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={cx('ff-sigil', 'ff-sigil--tower', `ff-sigil--${type}`, className)}
      focusable="false"
      {...a11y(title)}
    >
      <CoreDefs uid={uid} accent={accent} />
      <TowerFrame uid={uid} accent={accent} />
      <g clipPath={`url(#${uid}-clip)`}>{renderTowerArt(type, uid, accent)}</g>
      <TowerSheen uid={uid} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Enemy & boss seals                                                  */
/* ------------------------------------------------------------------ */

function EnemyFrame({ uid, accent, boss }: ArtProps & { boss: boolean }) {
  const outer = boss ? 28.1 : 29.2;
  const spikes = boss
    ? Array.from({ length: 12 }).map((_, i) => {
        const a = (i * 30 - 90) * (Math.PI / 180);
        const half = 0.1;
        const p1 = `${32 + Math.cos(a - half) * (outer - 0.8)},${32 + Math.sin(a - half) * (outer - 0.8)}`;
        const p2 = `${32 + Math.cos(a) * 31.5},${32 + Math.sin(a) * 31.5}`;
        const p3 = `${32 + Math.cos(a + half) * (outer - 0.8)},${32 + Math.sin(a + half) * (outer - 0.8)}`;
        return <path key={i} d={`M${p1} L${p2} L${p3} Z`} fill={i % 2 === 0 ? accent : GOLD} opacity={i % 2 === 0 ? 0.62 : 0.55} />;
      })
    : null;
  return (
    <g>
      <defs>
        <clipPath id={`${uid}-clip`}>
          <circle cx="32" cy="32" r={boss ? 25.7 : 24.7} />
        </clipPath>
      </defs>
      {spikes}
      <circle cx="32" cy="32" r={outer} fill={`url(#${uid}-bg)`} stroke={boss ? GOLD : '#c9a15b'} strokeOpacity={boss ? 0.9 : 0.72} strokeWidth={boss ? 1.5 : 1.2} />
      <circle cx="32" cy="32" r={outer - 3.8} fill="none" stroke={accent} strokeOpacity="0.35" strokeWidth="0.8" />
      <circle cx="32" cy="32" r="23.4" fill={`url(#${uid}-glow)`} />
      {boss ? (
        <g fill={GOLD}>
          <circle cx="32" cy="3.4" r="1.25" />
          <circle cx="32" cy="60.6" r="1.25" />
          <circle cx="3.4" cy="32" r="1.25" />
          <circle cx="60.6" cy="32" r="1.25" />
        </g>
      ) : (
        <g fill={accent} opacity="0.75">
          {[0, 90, 180, 270].map((deg) => {
            const [x, y] = polar(32, 32, 27.6, deg);
            return <circle key={deg} cx={x} cy={y} r="0.95" />;
          })}
        </g>
      )}
    </g>
  );
}

function ThrallArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-helm`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#d5e2f2" />
          <stop offset="0.42" stopColor="#8da2ba" />
          <stop offset="0.8" stopColor="#465a73" />
          <stop offset="1" stopColor="#1b283a" />
        </linearGradient>
      </defs>
      {/* tattered cloak */}
      <path
        d="M15 49.8 C16 41 20 36 25 34 L39 34 C44 36 48 41 49 49.8 L44.5 48.2 L41 51.4 L36.5 49.4 L32 52 L27.5 49.4 L23 51.4 L19.5 48.2 Z"
        fill="#172337"
        stroke="#4d627b"
        strokeOpacity="0.6"
        strokeWidth="0.8"
      />
      {/* spear */}
      <path d="M16.5 49.5 L41.5 17.5" stroke="#8f795d" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M43.6 11.8 L46 17.2 L42.4 21.2 L39.4 16.6 Z" fill={`url(#${uid}-steel)`} stroke={GOLD} strokeOpacity="0.5" strokeWidth="0.6" />
      <path d="M42.6 16.4 L41.8 19.4" stroke="#7d571f" strokeWidth="0.8" />
      {/* gorget */}
      <path
        d="M22 43.5 C25 40.5 39 40.5 42 43.5 L44.5 50 C39.5 48.6 35 49.8 32 51.2 C29 49.8 24.5 48.6 19.5 50 Z"
        fill="#233349"
        stroke="#8fa6c0"
        strokeOpacity="0.4"
        strokeWidth="0.8"
      />
      <g fill="none" stroke="#a8bdd4" strokeOpacity="0.55" strokeWidth="0.7">
        <path d="M25.5 45.8 q2.2 2 4.4 0 M30.6 46.3 q2.2 2 4.4 0 M36.2 45.8 q2.2 2 4.4 0" />
        <path d="M27.6 49 q2.2 2 4.4 0 M33.2 49.6 q2.2 2 4.4 0" />
      </g>
      {/* helmet */}
      <path
        d="M23.5 30.2 C23.5 22.6 26.7 16.8 32 16.8 C37.3 16.8 40.5 22.6 40.5 30.2 L39.2 36.6 L24.8 36.6 Z"
        fill={`url(#${uid}-helm)`}
        stroke="#dbe8f8"
        strokeOpacity="0.45"
        strokeWidth="0.9"
      />
      <path d="M32 17.2 C30.2 21.8 29.6 26.8 29.8 36" stroke="#fff" strokeOpacity="0.22" strokeWidth="1.1" fill="none" />
      <path d="M23.5 29.4 Q32 33.2 40.5 29.4 L40 33 Q32 36.8 24 33 Z" fill="#38495f" stroke="#c9a15b" strokeOpacity="0.65" strokeWidth="0.7" />
      {/* eye slits */}
      <path d="M25.8 29.9 L29.8 28.8 L29.6 31.7 L26.2 32.2 Z" fill="#080d16" />
      <path d="M38.2 29.9 L34.2 28.8 L34.4 31.7 L37.8 32.2 Z" fill="#080d16" />
      <circle cx="28.1" cy="30.6" r="0.9" fill={ICE} />
      <circle cx="35.9" cy="30.6" r="0.9" fill={ICE} />
      {/* nasal & cheek plates */}
      <path d="M30.5 30.9 L33.5 30.9 L33 41.8 L31 41.8 Z" fill="#5d7088" stroke="#dbe8f8" strokeOpacity="0.35" strokeWidth="0.6" />
      <path d="M24.4 34.4 L27.2 35 L27.6 41 L25.2 38.8 Z" fill="#465a73" />
      <path d="M39.6 34.4 L36.8 35 L36.4 41 L38.8 38.8 Z" fill="#465a73" />
      <path d="M26.5 37.2 L37.5 37.2" stroke="#1a2638" strokeWidth="0.8" opacity="0.8" />
      {/* rust */}
      <path d="M38 22.5 L39.6 24 L38.8 26.2" stroke="#b4825c" strokeWidth="0.9" opacity="0.7" fill="none" />
      <g fill={accent} opacity="0.4">
        <circle cx="17.4" cy="46.2" r="0.9" />
        <circle cx="47.2" cy="44.6" r="0.8" />
      </g>
    </g>
  );
}

function GhoulArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-skin`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#e2e7c5" />
          <stop offset="0.5" stopColor="#b6bf97" />
          <stop offset="1" stopColor="#6d7752" />
        </linearGradient>
      </defs>
      {/* hunched shoulders */}
      <path d="M13.8 47 C15 38 20.5 33.8 25.5 32.6 L38.5 32.6 C43.5 33.8 49 38 50.2 47 Z" fill="#263023" stroke="#657450" strokeOpacity="0.7" strokeWidth="0.8" />
      {/* pointed ears */}
      <path d="M23.2 25 L16.6 19.6 L20 28.4 Z" fill="#a8b28e" stroke="#586243" strokeWidth="0.6" />
      <path d="M40.8 25 L47.4 19.6 L44 28.4 Z" fill="#a8b28e" stroke="#586243" strokeWidth="0.6" />
      {/* gaunt head */}
      <path
        d="M32 13.6 C24.4 13.6 20.8 19.4 21.8 26.2 C22.6 30.4 25.2 33.2 25.8 37.6 C26.4 42.8 28.7 46.8 32 47.6 C35.3 46.8 37.6 42.8 38.2 37.6 C38.8 33.2 41.4 30.4 42.2 26.2 C43.2 19.4 39.6 13.6 32 13.6 Z"
        fill={`url(#${uid}-skin)`}
        stroke="#5e6a47"
        strokeWidth="0.9"
      />
      <path d="M27.8 17.4 Q32 15.9 36.2 17.4 M29.4 20.2 Q32 19.2 34.6 20.2" fill="none" stroke="#687552" strokeWidth="0.7" opacity="0.7" />
      {/* eye sockets */}
      <path d="M24.8 25.4 C26.9 23.2 30.2 23.4 31.5 25.8 C30.1 28.7 26.5 29.1 24.8 25.4 Z" fill="#10140d" />
      <path d="M39.2 25.4 C37.1 23.2 33.8 23.4 32.5 25.8 C33.9 28.7 37.5 29.1 39.2 25.4 Z" fill="#10140d" />
      <circle cx="27.7" cy="25.9" r="1.25" fill="#d8ff7d" />
      <circle cx="36.3" cy="25.9" r="1.25" fill="#d8ff7d" />
      <circle cx="27.7" cy="25.9" r="2.8" fill="#d8ff7d" opacity="0.24" />
      <circle cx="36.3" cy="25.9" r="2.8" fill="#d8ff7d" opacity="0.24" />
      {/* nose */}
      <path d="M30.8 30.8 L32 32.6 L33.2 30.8" fill="none" stroke="#293020" strokeWidth="1" strokeLinecap="round" />
      {/* gaping mouth & teeth */}
      <path d="M25.8 36.6 C28.6 39.4 35.4 39.4 38.2 36.6 C37 42 34.8 44.4 32 44.8 C29.2 44.4 27 42 25.8 36.6 Z" fill="#160f10" />
      <g fill="#e8e3c2">
        <path d="M27.2 37.6 L28.4 40.4 L29.6 38.2 Z" />
        <path d="M30 38.4 L31 41.6 L32 38.6 Z" />
        <path d="M32.4 38.6 L33.4 41.6 L34.4 38.4 Z" />
        <path d="M35 38.2 L36.2 40.6 L37.1 37.8 Z" />
        <path d="M28.8 44.2 L29.6 42.2 L30.5 44.3 Z" />
        <path d="M31.1 44.6 L32 42.6 L32.9 44.6 Z" />
        <path d="M33.5 44.3 L34.4 42.2 L35.2 44.2 Z" />
      </g>
      {/* clawed hands */}
      <path
        d="M16.8 47.8 C14 44.2 13 39.4 13.6 35.2 C15.7 37.4 17.2 39.8 17.9 42.5 C18.4 39.2 19.9 36.8 22.4 35.3 C21.6 38.8 21.5 42.2 22.6 45.6 Z"
        fill="#9eaa82"
        stroke="#4a5538"
        strokeWidth="0.7"
      />
      <path
        d="M16.8 47.8 C14 44.2 13 39.4 13.6 35.2 C15.7 37.4 17.2 39.8 17.9 42.5 C18.4 39.2 19.9 36.8 22.4 35.3 C21.6 38.8 21.5 42.2 22.6 45.6 Z"
        fill="#9eaa82"
        stroke="#4a5538"
        strokeWidth="0.7"
        transform="translate(64 0) scale(-1 1)"
      />
      {/* motion scratches */}
      <g stroke={accent} strokeOpacity="0.28" strokeWidth="1.1" strokeLinecap="round">
        <path d="M15 20 L21.6 13" />
        <path d="M47.4 22.6 L51.6 17" />
        <path d="M48.2 47.2 L52 42.8" />
      </g>
    </g>
  );
}

function AcolyteArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-robe`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#1d5c4f" />
          <stop offset="0.55" stopColor="#0c2a26" />
          <stop offset="1" stopColor="#05110f" />
        </linearGradient>
        <linearGradient id={`${uid}-skin`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#e1fff2" />
          <stop offset="0.6" stopColor="#9fdcc8" />
          <stop offset="1" stopColor="#5d9d8c" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="26.6" r="14" fill="none" stroke={accent} strokeOpacity="0.42" strokeWidth="0.8" strokeDasharray="1.5 3.2" />
      <g stroke={accent} strokeOpacity="0.42" strokeWidth="0.8" strokeLinecap="round">
        <path d="M32 8.8 V11.2" />
        <path d="M20.6 12.8 L22.6 14.8" />
        <path d="M43.4 12.8 L41.4 14.8" />
      </g>
      {/* robe */}
      <path
        d="M14.8 49.4 C15 38 17.8 26.2 26.2 17.4 C29 14.5 32 11.4 32 11.4 C32 11.4 35 14.5 37.8 17.4 C46.2 26.2 49 38 49.2 49.4 Z"
        fill={`url(#${uid}-robe)`}
        stroke={accent}
        strokeOpacity="0.48"
        strokeWidth="0.9"
      />
      <path d="M20.8 33 C21.8 39 21.4 44 19.8 48 M43.2 33 C42.2 39 42.6 44 44.2 48" fill="none" stroke={accent} strokeOpacity="0.25" strokeWidth="1" />
      {/* hood opening */}
      <path
        d="M32 15.2 C25.8 17 22.8 23.4 24.3 31.2 C25.8 38.3 32 43.4 32 43.4 C32 43.4 38.2 38.3 39.7 31.2 C41.2 23.4 38.2 17 32 15.2 Z"
        fill="#051210"
      />
      {/* face */}
      <path
        d="M32 21.4 C27.8 21.4 25.9 26.6 27.3 31.2 C28.7 35.4 32 37.9 32 37.9 C32 37.9 35.3 35.4 36.7 31.2 C38.1 26.6 36.2 21.4 32 21.4 Z"
        fill={`url(#${uid}-skin)`}
      />
      <path d="M28.2 28.4 Q29.7 27.2 31.1 28.7 M35.8 28.4 Q34.3 27.2 32.9 28.7" fill="none" stroke="#143c35" strokeWidth="1.1" strokeLinecap="round" />
      <circle cx="29.6" cy="29" r="0.8" fill={accent} />
      <circle cx="34.4" cy="29" r="0.8" fill={accent} />
      <path d="M24.6 31.4 C25.6 37.9 32 43.4 32 43.4 C32 43.4 38.4 37.9 39.4 31.4" fill="none" stroke={accent} strokeOpacity="0.45" strokeWidth="0.8" />
      {/* healing orb */}
      <circle cx="32" cy="40.4" r="8" fill={accent} opacity="0.18" />
      <circle cx="32" cy="40.4" r="4.2" fill={`url(#${uid}-accent)`} stroke="#eafff5" strokeOpacity="0.5" strokeWidth="0.6" />
      <path d="M32 37.8 V43 M29.4 40.4 H34.6" stroke="#f2fffb" strokeWidth="1.25" strokeLinecap="round" />
      {/* cupped hands */}
      <path d="M23.2 45.6 C25.2 43.2 27.8 42.2 29.8 43 L29.8 46.2 C27.6 46.4 25.6 47.4 24.2 49.2 Z" fill="#9ddccb" stroke="#315f53" strokeWidth="0.6" />
      <path
        d="M23.2 45.6 C25.2 43.2 27.8 42.2 29.8 43 L29.8 46.2 C27.6 46.4 25.6 47.4 24.2 49.2 Z"
        fill="#9ddccb"
        stroke="#315f53"
        strokeWidth="0.6"
        transform="translate(64 0) scale(-1 1)"
      />
      <g fill="#c8fff0">
        <circle cx="21.8" cy="39" r="1" />
        <circle cx="42" cy="38" r="1.1" />
        <circle cx="37" cy="46" r="0.8" />
      </g>
    </g>
  );
}

function GolemArt({ uid }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-stone`} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor="#e4dcc8" />
          <stop offset="0.45" stopColor="#a99e88" />
          <stop offset="0.8" stopColor="#5b5346" />
          <stop offset="1" stopColor="#26211c" />
        </linearGradient>
        <linearGradient id={`${uid}-stone-dark`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#6f6757" />
          <stop offset="0.5" stopColor="#3d382f" />
          <stop offset="1" stopColor="#171512" />
        </linearGradient>
      </defs>
      {/* shoulders */}
      <path d="M13.4 47.8 L14.8 38.6 L22.6 32.2 L41.4 32.2 L49.2 38.6 L50.6 47.8 Z" fill={`url(#${uid}-stone-dark)`} stroke="#d6c9ae" strokeOpacity="0.35" strokeWidth="0.9" />
      <path d="M13.8 43.6 L15.8 36.8 L23.6 33.2 L25 38.2 L19.6 44.8 Z" fill={`url(#${uid}-stone)`} stroke="#2c261f" strokeWidth="0.7" />
      <path
        d="M13.8 43.6 L15.8 36.8 L23.6 33.2 L25 38.2 L19.6 44.8 Z"
        fill={`url(#${uid}-stone)`}
        stroke="#2c261f"
        strokeWidth="0.7"
        transform="translate(64 0) scale(-1 1)"
      />
      {/* head */}
      <path
        d="M23 18 L41 18 L45 25.2 L43 33.8 L45.8 41.8 L39.4 48.2 L24.6 48.2 L18.2 41.8 L21 33.8 L19 25.2 Z"
        fill={`url(#${uid}-stone)`}
        stroke="#463e33"
        strokeWidth="0.9"
      />
      <path d="M24 18.4 L18.8 13 L27 15.4 Z" fill="#9e947f" stroke="#463e33" strokeWidth="0.6" />
      <path d="M40 18.4 L45.2 13 L37 15.4 Z" fill="#9e947f" stroke="#463e33" strokeWidth="0.6" />
      {/* brow */}
      <path d="M20.8 25 L43.2 25 L41.4 29.6 L22.6 29.6 Z" fill="#756955" stroke="#473d30" strokeWidth="0.7" />
      {/* ember eyes */}
      <path d="M23.6 30 L30 30 L29.2 35 L24.6 34.6 Z" fill="#120d09" />
      <path d="M40.4 30 L34 30 L34.8 35 L39.4 34.6 Z" fill="#120d09" />
      <circle cx="27" cy="32.4" r="1.5" fill="#ffb15c" />
      <circle cx="37" cy="32.4" r="1.5" fill="#ffb15c" />
      <circle cx="27" cy="32.4" r="3.4" fill="#ff9a62" opacity="0.22" />
      <circle cx="37" cy="32.4" r="3.4" fill="#ff9a62" opacity="0.22" />
      {/* nose */}
      <path d="M32 31.6 L34.2 37.4 L32 38.8 L29.8 37.4 Z" fill="#19130e" />
      {/* jaw */}
      <path d="M24.8 40.8 L39.2 40.8 L38.2 46.4 L25.8 46.4 Z" fill="#17110d" />
      <g fill="#e9dfc8">
        <rect x="26.4" y="41.4" width="2.4" height="2.6" rx="0.4" />
        <rect x="29.6" y="41.4" width="2.4" height="2.6" rx="0.4" />
        <rect x="32.8" y="41.4" width="2.4" height="2.6" rx="0.4" />
        <rect x="35.8" y="41.4" width="2" height="2.6" rx="0.4" />
        <rect x="27.2" y="44.4" width="2" height="2" rx="0.3" />
        <rect x="30.2" y="44.4" width="2" height="2" rx="0.3" />
        <rect x="33.2" y="44.4" width="2" height="2" rx="0.3" />
      </g>
      {/* cracks */}
      <g fill="none" stroke="#ffb15c" strokeOpacity="0.7" strokeWidth="0.8" strokeLinecap="round">
        <path d="M30.6 19.2 L31.6 23.2 L30.2 24.6" />
        <path d="M17.8 39.2 L20.4 40.4 L19.8 43" />
        <path d="M46.4 38.8 L43.8 40.2 L45 43.2" />
      </g>
    </g>
  );
}

function WraithArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-shroud`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#3f6285" />
          <stop offset="0.45" stopColor="#142b45" />
          <stop offset="1" stopColor="#071221" />
        </linearGradient>
      </defs>
      {/* crescent moon */}
      <path d="M46 14.6 C41.4 13.8 37.4 16.8 36.8 21.4 C40.4 19.8 43.4 20.6 45.8 23 C47.4 20.4 47.6 17.4 46 14.6 Z" fill={ICE} opacity="0.35" />
      {/* drifting wisps */}
      <path d="M14.6 31 C11.8 35.4 12.2 39.6 15 42.4" fill="none" stroke={accent} strokeOpacity="0.45" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M49.4 34 C52.4 38 51.6 42 49 44.4" fill="none" stroke={accent} strokeOpacity="0.45" strokeWidth="1.1" strokeLinecap="round" />
      {/* ghost shroud */}
      <path
        d="M32 11.4 C22.6 11.4 17.4 18.8 18.2 27.8 C18.8 33.2 22 37.2 24.2 42 C26.2 46.4 24.4 50.4 20 52.6 C25.6 54.2 29.8 51.8 32 48 C34.2 51.8 38.4 54.2 44 52.6 C39.6 50.4 37.8 46.4 39.8 42 C42 37.2 45.2 33.2 45.8 27.8 C46.6 18.8 41.4 11.4 32 11.4 Z"
        fill={`url(#${uid}-shroud)`}
        stroke={accent}
        strokeOpacity="0.55"
        strokeWidth="0.9"
      />
      {/* hood void */}
      <path
        d="M32 15 C25.2 15 21.2 21.4 22.6 29 C23.8 35.6 27.8 40.6 32 43.4 C36.2 40.6 40.2 35.6 41.4 29 C42.8 21.4 38.8 15 32 15 Z"
        fill="#050f1c"
      />
      {/* spectral eyes */}
      <path d="M25.6 27 C27.8 25.4 30.6 26.4 31.4 28.9 C29 30.6 26.4 30.2 25.6 27 Z" fill="#e3fbff" />
      <path d="M38.4 27 C36.2 25.4 33.4 26.4 32.6 28.9 C35 30.6 37.6 30.2 38.4 27 Z" fill="#e3fbff" />
      <circle cx="28.6" cy="28.2" r="1.1" fill="#72d5fb" />
      <circle cx="35.4" cy="28.2" r="1.1" fill="#72d5fb" />
      <circle cx="28.6" cy="28.2" r="3" fill={accent} opacity="0.25" />
      <circle cx="35.4" cy="28.2" r="3" fill={accent} opacity="0.25" />
      {/* veil */}
      <path d="M30.2 35.2 C31 37.8 31 39.6 32 41.4 C33 39.6 33 37.8 33.8 35.2" fill="none" stroke={accent} strokeOpacity="0.48" strokeWidth="0.9" strokeLinecap="round" />
      <path d="M22 35 C23.2 40 24.6 44 27 47 M42 35 C40.8 40 39.4 44 37 47" fill="none" stroke={ICE} strokeOpacity="0.22" strokeWidth="0.9" />
      <g fill={ICE}>
        <circle cx="17" cy="23.6" r="1.2" opacity="0.8" />
        <circle cx="49" cy="28" r="0.9" opacity="0.6" />
        <circle cx="19.4" cy="45.6" r="0.8" opacity="0.5" />
      </g>
    </g>
  );
}

function DreadknightArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-armor`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#9aa9bd" />
          <stop offset="0.35" stopColor="#4d5b70" />
          <stop offset="0.72" stopColor="#293244" />
          <stop offset="1" stopColor="#101521" />
        </linearGradient>
        <linearGradient id={`${uid}-horn`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#3e2b32" />
          <stop offset="0.55" stopColor="#a96e6e" />
          <stop offset="1" stopColor="#ffd6c9" />
        </linearGradient>
      </defs>
      {/* crimson cloak */}
      <path d="M13.4 48.8 C15.4 39.6 21.4 34.4 27 33 L37 33 C42.6 34.4 48.6 39.6 50.6 48.8 Z" fill="#32151d" stroke={accent} strokeOpacity="0.35" strokeWidth="0.8" />
      <path d="M18 47.4 C20 42.8 22 39.8 25 37.8 M46 47.4 C44 42.8 42 39.8 39 37.8" fill="none" stroke={accent} strokeOpacity="0.25" strokeWidth="0.9" />
      {/* horns */}
      <path d="M24.8 23 C20.2 22.8 16.4 20.2 14.8 15.6 C18.6 17.2 22.6 17.8 27.4 17.6 Z" fill={`url(#${uid}-horn)`} stroke={GOLD} strokeOpacity="0.35" strokeWidth="0.7" />
      <path d="M39.2 23 C43.8 22.8 47.6 20.2 49.2 15.6 C45.4 17.2 41.4 17.8 36.6 17.6 Z" fill={`url(#${uid}-horn)`} stroke={GOLD} strokeOpacity="0.35" strokeWidth="0.7" />
      {/* helm */}
      <path
        d="M24.2 26 C24.2 18.6 27.2 13.6 32 13.6 C36.8 13.6 39.8 18.6 39.8 26 L40.8 34.4 L38.2 39.2 L25.8 39.2 L23.2 34.4 Z"
        fill={`url(#${uid}-armor)`}
        stroke="#dbe8f8"
        strokeOpacity="0.4"
        strokeWidth="0.9"
      />
      <path d="M32 13.8 V25.4" stroke="#f4f8ff" strokeOpacity="0.35" strokeWidth="1" />
      {/* crimson plume */}
      <path d="M32 13.8 C32.6 9.6 36.4 8.4 39 10.4 C36.4 11.2 35.4 13 35.2 16.4 Z" fill={accent} stroke="#ffb3b3" strokeOpacity="0.5" strokeWidth="0.5" />
      {/* brow */}
      <path d="M23.8 25.8 Q32 29.8 40.2 25.8 L40.6 29.8 Q32 33.8 23.4 29.8 Z" fill="#3a2a34" stroke="#c9a15b" strokeOpacity="0.65" strokeWidth="0.7" />
      {/* visor */}
      <path d="M25.8 29.7 L38.2 29.7 L36.8 33.4 L27.2 33.4 Z" fill="#08090f" />
      <path d="M27 31.2 L30.6 31.2" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M33.4 31.2 L37 31.2" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="28.8" cy="31.2" r="1.8" fill={accent} opacity="0.26" />
      <circle cx="35.2" cy="31.2" r="1.8" fill={accent} opacity="0.26" />
      {/* nasal */}
      <path d="M30.9 28.8 L33.1 28.8 L32.9 37.6 L31.1 37.6 Z" fill="#4a5a71" stroke="#dbe8f8" strokeOpacity="0.35" strokeWidth="0.55" />
      {/* pauldrons */}
      <path d="M15.8 43.8 C17.6 38.6 21.2 36 25.2 35.6 L25.4 41.8 L20.4 47.4 L15 47.2 Z" fill={`url(#${uid}-armor)`} stroke={GOLD} strokeOpacity="0.45" strokeWidth="0.7" />
      <path
        d="M15.8 43.8 C17.6 38.6 21.2 36 25.2 35.6 L25.4 41.8 L20.4 47.4 L15 47.2 Z"
        fill={`url(#${uid}-armor)`}
        stroke={GOLD}
        strokeOpacity="0.45"
        strokeWidth="0.7"
        transform="translate(64 0) scale(-1 1)"
      />
      {/* gorget */}
      <path d="M26 39.2 L38 39.2 L41 48.6 L23 48.6 Z" fill="#1c283b" stroke="#8ea4be" strokeOpacity="0.4" strokeWidth="0.8" />
      <path d="M32 42 L34.2 44.6 L32 47.4 L29.8 44.6 Z" fill={`url(#${uid}-gold)`} />
      <g fill={GOLD}>
        <circle cx="19" cy="43" r="0.8" />
        <circle cx="45" cy="43" r="0.8" />
        <circle cx="26.2" cy="20.4" r="0.7" />
        <circle cx="37.8" cy="20.4" r="0.7" />
      </g>
    </g>
  );
}

/* ------------------------------- bosses --------------------------- */

function GravewardenArt({ uid }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-horn`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#254a43" />
          <stop offset="0.55" stopColor="#7db6a0" />
          <stop offset="1" stopColor="#e9f2e6" />
        </linearGradient>
        <linearGradient id={`${uid}-face`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#d5e9d8" />
          <stop offset="0.5" stopColor="#8eb3a2" />
          <stop offset="1" stopColor="#3d6155" />
        </linearGradient>
      </defs>
      {/* binding chains */}
      <g fill="none" stroke="#c9a15b" strokeOpacity="0.5" strokeWidth="1" strokeDasharray="1.6 2.2">
        <path d="M17 36 C20 41 24 44 29 45" />
        <path d="M47 36 C44 41 40 44 35 45" />
      </g>
      {/* shoulders */}
      <path d="M13 48.6 C14.6 40.8 20.6 36.4 27 35.4 L37 35.4 C43.4 36.4 49.4 40.8 51 48.6 Z" fill="#112c2a" stroke={GOLD} strokeOpacity="0.45" strokeWidth="0.9" />
      <path d="M15.4 45.6 C18 41.2 22 38.8 26 37.6 M48.6 45.6 C46 41.2 42 38.8 38 37.6" fill="none" stroke={GOLD} strokeOpacity="0.45" strokeWidth="0.8" />
      {/* horns */}
      <path d="M25 23.4 C19.8 23.2 15 20.6 13.4 15.2 C17.6 17.2 22 17.8 27.4 17.4 Z" fill={`url(#${uid}-horn)`} stroke="#e9f2e6" strokeOpacity="0.35" strokeWidth="0.7" />
      <path d="M39 23.4 C44.2 23.2 49 20.6 50.6 15.2 C46.4 17.2 42 17.8 36.6 17.4 Z" fill={`url(#${uid}-horn)`} stroke="#e9f2e6" strokeOpacity="0.35" strokeWidth="0.7" />
      {/* warden face / helm */}
      <path
        d="M32 13.2 C25.4 13.2 21.6 18.2 22.2 25.4 L24.4 34.8 L26.8 39.6 L37.2 39.6 L39.6 34.8 L41.8 25.4 C42.4 18.2 38.6 13.2 32 13.2 Z"
        fill={`url(#${uid}-face)`}
        stroke="#d6e8d8"
        strokeOpacity="0.55"
        strokeWidth="0.9"
      />
      <path d="M23.2 24.6 Q32 28.8 40.8 24.6 M24 28.2 Q32 31.8 40 28.2" fill="none" stroke="#35584e" strokeWidth="1" opacity="0.8" />
      <path d="M25 26.9 L30.6 26 L30 31.2 L25.8 31.4 Z" fill="#071412" />
      <path d="M39 26.9 L33.4 26 L34 31.2 L38.2 31.4 Z" fill="#071412" />
      <circle cx="28" cy="28.8" r="1.4" fill="#8cffc9" />
      <circle cx="36" cy="28.8" r="1.4" fill="#8cffc9" />
      <circle cx="28" cy="28.8" r="3.4" fill="#86d5b0" opacity="0.28" />
      <circle cx="36" cy="28.8" r="3.4" fill="#86d5b0" opacity="0.28" />
      {/* keyhole rune */}
      <circle cx="32" cy="20.2" r="1.5" fill={GOLD} />
      <path d="M32 21.6 V24" stroke={GOLD} strokeWidth="1.2" />
      {/* nose & jaw */}
      <path d="M32 31 L33.8 36 L32 37.2 L30.2 36 Z" fill="#0b1b18" />
      <path d="M27.2 35.8 L36.8 35.8 L35.8 39 L28.2 39 Z" fill="#0b1b18" />
      <g fill="#d9ead9">
        <rect x="28.4" y="36.2" width="2.2" height="1.8" />
        <rect x="31" y="36.2" width="2.2" height="1.8" />
        <rect x="33.6" y="36.2" width="2" height="1.8" />
      </g>
      {/* lantern chain */}
      <path d="M32 39.4 V42.2" stroke={GOLD} strokeWidth="1.1" />
      {/* lantern glow */}
      <circle cx="32" cy="46.2" r="8.4" fill="#86d5b0" opacity="0.24" />
      <circle cx="32" cy="46.2" r="4.2" fill="#86d5b0" opacity="0.32" />
      {/* lantern */}
      <path d="M27.4 41.8 L36.6 41.8 L38.2 49 L32 52.4 L25.8 49 Z" fill="#16221f" stroke={GOLD} strokeWidth="1.1" />
      <path d="M29.4 43.4 L34.6 43.4 L35.6 48.2 L32 50.2 L28.4 48.2 Z" fill="#86d5b0" />
      <path d="M32 44.6 C30.6 46.2 30.8 48 32 49 C33.2 48 33.4 46.2 32 44.6 Z" fill="#effff3" />
      <path d="M32 40.2 L35.4 42.2 L32 44.2 L28.6 42.2 Z" fill={GOLD} />
    </g>
  );
}

function BoneTyrantArt({ uid }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-bone`} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor="#fff4dc" />
          <stop offset="0.42" stopColor="#e0c18a" />
          <stop offset="0.8" stopColor="#9b7c4e" />
          <stop offset="1" stopColor="#513e25" />
        </linearGradient>
        <linearGradient id={`${uid}-crown`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#fff7d9" />
          <stop offset="0.42" stopColor="#ffd58d" />
          <stop offset="0.8" stopColor="#d7953d" />
          <stop offset="1" stopColor="#7d511f" />
        </linearGradient>
      </defs>
      {/* crossbones */}
      <g stroke="#c9b58d" strokeWidth="2.5" strokeLinecap="round" opacity="0.68">
        <path d="M15.4 48.4 L47.6 16.4" />
        <path d="M48.6 48.4 L16.4 16.4" />
      </g>
      <g fill="#d9c7a0" opacity="0.82">
        <circle cx="15.4" cy="47.2" r="2.2" />
        <circle cx="17.6" cy="49.4" r="2.2" />
        <circle cx="48.6" cy="47.2" r="2.2" />
        <circle cx="46.4" cy="49.4" r="2.2" />
        <circle cx="46.6" cy="15.8" r="2.2" />
        <circle cx="48.8" cy="17.8" r="2.2" />
        <circle cx="17.4" cy="15.8" r="2.2" />
        <circle cx="15.2" cy="17.8" r="2.2" />
      </g>
      {/* skull */}
      <path
        d="M32 17.8 C23.8 17.8 19.2 23.2 19.6 30 C20 34.6 22.6 37.6 24.8 40.4 L25.6 46.2 L28.8 49.6 L35.2 49.6 L38.4 46.2 L39.2 40.4 C41.4 37.6 44 34.6 44.4 30 C44.8 23.2 40.2 17.8 32 17.8 Z"
        fill={`url(#${uid}-bone)`}
        stroke="#5b4a2e"
        strokeWidth="0.9"
      />
      <path d="M22.4 34 C24.4 37 26.4 38.4 27.6 40.6 M41.6 34 C39.6 37 37.6 38.4 36.4 40.6" fill="none" stroke="#7a6644" strokeOpacity="0.55" strokeWidth="0.9" />
      <path d="M21.4 28 C25.6 25.8 38.4 25.8 42.6 28" fill="none" stroke="#705a36" strokeWidth="1.4" strokeLinecap="round" />
      {/* sockets */}
      <path d="M23.4 30.2 C25.8 28 30.2 28.4 31.4 31.4 C31 35.6 27.6 37.4 24.8 35.6 C23.6 34.4 23 32 23.4 30.2 Z" fill="#170f08" />
      <path d="M40.6 30.2 C38.2 28 33.8 28.4 32.6 31.4 C33 35.6 36.4 37.4 39.2 35.6 C40.4 34.4 41 32 40.6 30.2 Z" fill="#170f08" />
      <circle cx="27.7" cy="32.2" r="1.5" fill="#ffc06c" />
      <circle cx="36.3" cy="32.2" r="1.5" fill="#ffc06c" />
      <circle cx="27.7" cy="32.2" r="3.6" fill="#ff9a62" opacity="0.28" />
      <circle cx="36.3" cy="32.2" r="3.6" fill="#ff9a62" opacity="0.28" />
      {/* nose / mouth */}
      <path d="M32 35.6 L35 40.4 L32 42.4 L29 40.4 Z" fill="#170f08" />
      <path d="M25.6 43.6 L38.4 43.6 L37.6 47.2 L26.4 47.2 Z" fill="#170f08" />
      <g fill="#f3e8cc">
        <rect x="27" y="43.9" width="2.2" height="2.6" rx="0.3" />
        <rect x="29.8" y="43.9" width="2.2" height="2.6" rx="0.3" />
        <rect x="32.6" y="43.9" width="2.2" height="2.6" rx="0.3" />
        <rect x="35.4" y="43.9" width="1.8" height="2.6" rx="0.3" />
      </g>
      {/* tusks */}
      <path d="M24 41.2 C19.4 39.6 16.8 35.6 17 30.8 C19.8 34.6 23 36.8 27.6 37.6 Z" fill="#e8d7b0" stroke="#6b5837" strokeWidth="0.7" />
      <path d="M40 41.2 C44.6 39.6 47.2 35.6 47 30.8 C44.2 34.6 41 36.8 36.4 37.6 Z" fill="#e8d7b0" stroke="#6b5837" strokeWidth="0.7" />
      {/* crown */}
      <path d="M21.4 18.4 L42.6 18.4 L43.4 22.4 L20.6 22.4 Z" fill={`url(#${uid}-crown)`} stroke="#6d4a1c" strokeWidth="0.8" />
      <path d="M21.4 18.6 L22.8 10.8 L27.4 16.8 Z" fill={`url(#${uid}-crown)`} stroke="#6d4a1c" strokeWidth="0.7" />
      <path d="M28 18.4 L29 9.2 L32 8.4 L35 9.2 L36 18.4 Z" fill={`url(#${uid}-crown)`} stroke="#6d4a1c" strokeWidth="0.7" />
      <path d="M42.6 18.6 L41.2 10.8 L36.6 16.8 Z" fill={`url(#${uid}-crown)`} stroke="#6d4a1c" strokeWidth="0.7" />
      <circle cx="22.8" cy="10.8" r="1.25" fill="#ffe9b8" />
      <circle cx="32" cy="8.4" r="1.5" fill="#ffe9b8" />
      <circle cx="41.2" cy="10.8" r="1.25" fill="#ffe9b8" />
      <path d="M24.8 20.4 H29 M35 20.4 H39.2" stroke="#6d4a1c" strokeOpacity="0.6" strokeWidth="0.7" />
    </g>
  );
}

function PaleMatriarchArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-veil`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#3d4a80" />
          <stop offset="0.5" stopColor="#1c2348" />
          <stop offset="1" stopColor="#080b1d" />
        </linearGradient>
        <linearGradient id={`${uid}-face`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#f4f7ff" />
          <stop offset="0.5" stopColor="#c2cdfa" />
          <stop offset="1" stopColor="#7e8bc4" />
        </linearGradient>
        <linearGradient id={`${uid}-crown`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#fff7d9" />
          <stop offset="0.5" stopColor="#f4c978" />
          <stop offset="1" stopColor="#8d6127" />
        </linearGradient>
      </defs>
      {/* halo */}
      <circle cx="32" cy="28" r="21.6" fill="none" stroke={accent} strokeOpacity="0.28" strokeWidth="0.8" strokeDasharray="1.4 3" />
      <g stroke={GOLD} strokeOpacity="0.5" strokeWidth="0.7">
        <path d="M13.5 22 L15.8 23.2" />
        <path d="M50.5 22 L48.2 23.2" />
        <path d="M32 6.8 V8.8" />
      </g>
      {/* spirit orbs */}
      <circle cx="16.4" cy="32.4" r="4" fill="#c7a4ff" opacity="0.18" />
      <circle cx="47.6" cy="32.4" r="4" fill="#c7a4ff" opacity="0.18" />
      <circle cx="16.4" cy="32.4" r="1.4" fill="#c7a4ff" opacity="0.85" />
      <circle cx="47.6" cy="32.4" r="1.4" fill="#c7a4ff" opacity="0.85" />
      {/* veil */}
      <path
        d="M32 11.2 C21.6 11.2 15 19.4 14.8 29.6 C14.7 37.8 18.8 44.4 23.6 50.4 L40.4 50.4 C45.2 44.4 49.3 37.8 49.2 29.6 C49 19.4 42.4 11.2 32 11.2 Z"
        fill={`url(#${uid}-veil)`}
        stroke={accent}
        strokeOpacity="0.5"
        strokeWidth="0.9"
      />
      <path d="M21 24 C19.8 32 20.8 40 24.8 47.2 M43 24 C44.2 32 43.2 40 39.2 47.2" fill="none" stroke={accent} strokeOpacity="0.22" strokeWidth="0.9" />
      {/* inner veil */}
      <path
        d="M32 16.6 C25.8 16.6 22.8 23.2 24.2 30.2 C25.6 36.8 29.6 41.4 32 43.4 C34.4 41.4 38.4 36.8 39.8 30.2 C41.2 23.2 38.2 16.6 32 16.6 Z"
        fill="#090d21"
        stroke="#ddc8ff"
        strokeOpacity="0.5"
        strokeWidth="0.8"
      />
      {/* pale face */}
      <path
        d="M32 19.4 C27 19.4 24.2 24.6 25.4 30.4 C26.6 36.2 29.8 40.2 32 41.4 C34.2 40.2 37.4 36.2 38.6 30.4 C39.8 24.6 37 19.4 32 19.4 Z"
        fill={`url(#${uid}-face)`}
        stroke="#f0f4ff"
        strokeOpacity="0.45"
        strokeWidth="0.6"
      />
      {/* eyes */}
      <path d="M26.4 28.6 Q28.8 26.8 31.2 28.8 Q28.9 30.9 26.4 28.6 Z" fill="#141a3a" />
      <path d="M37.6 28.6 Q35.2 26.8 32.8 28.8 Q35.1 30.9 37.6 28.6 Z" fill="#141a3a" />
      <circle cx="29" cy="28.7" r="0.9" fill="#e8f0ff" />
      <circle cx="35" cy="28.7" r="0.9" fill="#e8f0ff" />
      <circle cx="29" cy="28.7" r="2.2" fill={accent} opacity="0.3" />
      <circle cx="35" cy="28.7" r="2.2" fill={accent} opacity="0.3" />
      {/* third eye */}
      <path d="M32 21.4 L33.7 23.6 L32 25.9 L30.3 23.6 Z" fill="#ddc8ff" />
      <circle cx="32" cy="23.6" r="2.8" fill="#c7a4ff" opacity="0.22" />
      {/* lips */}
      <path d="M30.2 35.8 Q32 37.1 33.8 35.8 Q32 38.6 30.2 35.8 Z" fill="#40356b" />
      <path d="M28.6 32.8 L29.6 34.4" stroke="#8996c9" strokeOpacity="0.7" strokeWidth="0.6" />
      {/* crown */}
      <path d="M24.6 17.6 Q32 15 39.4 17.6" fill="none" stroke={`url(#${uid}-crown)`} strokeWidth="1.8" strokeLinecap="round" />
      <g stroke={`url(#${uid}-crown)`} strokeWidth="1.5" strokeLinejoin="round" fill={`url(#${uid}-crown)`}>
        <path d="M32 16.2 L32 8.8 L34.2 12 L32 14.2 L29.8 12 Z" />
        <path d="M27.6 16.6 L27 10.6 L30.4 13.8 Z" />
        <path d="M36.4 16.6 L37 10.6 L33.6 13.8 Z" />
        <path d="M24.4 17.6 L22.2 12.8 L27.4 15.4 Z" />
        <path d="M39.6 17.6 L41.8 12.8 L36.6 15.4 Z" />
      </g>
      <g fill="#c7a4ff">
        <circle cx="32" cy="8.8" r="1.1" />
        <circle cx="27" cy="10.6" r="0.9" />
        <circle cx="37" cy="10.6" r="0.9" />
        <circle cx="22.2" cy="12.8" r="0.8" />
        <circle cx="41.8" cy="12.8" r="0.8" />
      </g>
      {/* necklace */}
      <path d="M25.4 43.8 Q32 48.4 38.6 43.8" fill="none" stroke={GOLD} strokeOpacity="0.65" strokeWidth="0.9" />
      <path d="M32 44.2 L34.4 47.2 L32 50.2 L29.6 47.2 Z" fill={`url(#${uid}-crown)`} stroke="#f0f4ff" strokeOpacity="0.5" strokeWidth="0.5" />
      <path d="M32 46 L33 47.4 L32 48.8 L31 47.4 Z" fill="#e8f0ff" />
    </g>
  );
}

function HollowKingArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-robe`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#403060" />
          <stop offset="0.55" stopColor="#1e1537" />
          <stop offset="1" stopColor="#090613" />
        </linearGradient>
        <linearGradient id={`${uid}-crown`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#fff7d9" />
          <stop offset="0.4" stopColor="#ffd58d" />
          <stop offset="0.75" stopColor="#d99a43" />
          <stop offset="1" stopColor="#7a4f1e" />
        </linearGradient>
        <radialGradient id={`${uid}-void`} cx="50%" cy="46%" r="58%">
          <stop offset="0" stopColor="#2a1a4c" />
          <stop offset="0.6" stopColor="#0d081d" />
          <stop offset="1" stopColor="#05030c" />
        </radialGradient>
      </defs>
      {/* high collar */}
      <path d="M14.4 46.8 C11.4 37.8 13.8 28.8 21.4 22.6 C18.8 29.8 20.2 35.6 25.2 39.6 Z" fill="#201735" stroke={accent} strokeOpacity="0.45" strokeWidth="0.8" />
      <path d="M49.6 46.8 C52.6 37.8 50.2 28.8 42.6 22.6 C45.2 29.8 43.8 35.6 38.8 39.6 Z" fill="#201735" stroke={accent} strokeOpacity="0.45" strokeWidth="0.8" />
      {/* shoulders */}
      <path d="M13.4 49.6 C15.6 42.2 21.2 37.8 27.2 36.2 L36.8 36.2 C42.8 37.8 48.4 42.2 50.6 49.6 Z" fill={`url(#${uid}-robe)`} stroke={GOLD} strokeOpacity="0.35" strokeWidth="0.9" />
      <path d="M15 48.4 C18.4 44 22.4 41.6 26.4 40.6 M49 48.4 C45.6 44 41.6 41.6 37.6 40.6" fill="none" stroke={accent} strokeOpacity="0.28" strokeWidth="0.8" />
      {/* ghost flames at shoulders */}
      <path d="M17.6 39.6 C15 36.4 16.2 32.8 19.2 30.6 C18.2 33.4 19.4 35.4 21.8 37.2 Z" fill={accent} opacity="0.35" />
      <path d="M46.4 39.6 C49 36.4 47.8 32.8 44.8 30.6 C45.8 33.4 44.6 35.4 42.2 37.2 Z" fill={accent} opacity="0.35" />
      {/* hollow face */}
      <path
        d="M32 19.2 C24.4 19.2 20.8 24.8 21.6 31.4 C22.4 37.2 26.2 41.6 32 44.4 C37.8 41.6 41.6 37.2 42.4 31.4 C43.2 24.8 39.6 19.2 32 19.2 Z"
        fill={`url(#${uid}-void)`}
        stroke={accent}
        strokeOpacity="0.55"
        strokeWidth="0.9"
      />
      <path d="M32 21 C26 21 23.2 25.8 23.8 31.2 C24.4 35.8 27.4 39.4 32 41.8" fill="none" stroke={accent} strokeOpacity="0.2" strokeWidth="0.9" />
      {/* hollow eyes */}
      <path d="M25.2 28.6 C27.2 26.6 30.2 27.2 31.2 29.8 C29.2 31.8 26.4 32.2 25.2 28.6 Z" fill="#e8d8ff" />
      <path d="M38.8 28.6 C36.8 26.6 33.8 27.2 32.8 29.8 C34.8 31.8 37.6 32.2 38.8 28.6 Z" fill="#e8d8ff" />
      <circle cx="28.2" cy="29.4" r="1.15" fill="#8f63d9" />
      <circle cx="35.8" cy="29.4" r="1.15" fill="#8f63d9" />
      <circle cx="28.2" cy="29.4" r="3.3" fill={accent} opacity="0.35" />
      <circle cx="35.8" cy="29.4" r="3.3" fill={accent} opacity="0.35" />
      {/* third eye */}
      <path d="M32 21.4 L34 24 L32 26.8 L30 24 Z" fill="#ffe3ad" />
      <circle cx="32" cy="24" r="3.4" fill={GOLD} opacity="0.28" />
      {/* spectral grin */}
      <path d="M27 36.4 Q32 39.6 37 36.4" fill="none" stroke={accent} strokeOpacity="0.65" strokeWidth="1" strokeLinecap="round" />
      <g stroke="#e8d8ff" strokeOpacity="0.55" strokeWidth="0.7">
        <path d="M29 37.6 V39.2" />
        <path d="M32 38.2 V40.2" />
        <path d="M35 37.6 V39.2" />
      </g>
      <path d="M24.2 34 L26.4 35.2 M39.8 34 L37.6 35.2" stroke={GOLD} strokeOpacity="0.5" strokeWidth="0.7" />
      {/* clasp */}
      <path d="M32 43.8 L35.2 46.8 L32 50.2 L28.8 46.8 Z" fill={`url(#${uid}-crown)`} stroke="#fff1c9" strokeOpacity="0.5" strokeWidth="0.5" />
      {/* crown */}
      <path d="M22.4 19.2 L41.6 19.2 L42.6 22.6 L21.4 22.6 Z" fill={`url(#${uid}-crown)`} stroke="#5b3c14" strokeWidth="0.8" />
      <path d="M31.2 19.4 L32 8.6 L34.6 13.8 L32 19.6 Z" fill={`url(#${uid}-crown)`} stroke="#5b3c14" strokeWidth="0.7" />
      <path d="M27 19.2 L26 10.2 L31.4 15.6 L29.4 19.4 Z" fill={`url(#${uid}-crown)`} stroke="#5b3c14" strokeWidth="0.7" />
      <path d="M37 19.2 L38 10.2 L32.6 15.6 L34.6 19.4 Z" fill={`url(#${uid}-crown)`} stroke="#5b3c14" strokeWidth="0.7" />
      <path d="M23 19.2 L20.4 12.2 L26.6 16.4 L25.4 19.4 Z" fill={`url(#${uid}-crown)`} stroke="#5b3c14" strokeWidth="0.7" />
      <path d="M41 19.2 L43.6 12.2 L37.4 16.4 L38.6 19.4 Z" fill={`url(#${uid}-crown)`} stroke="#5b3c14" strokeWidth="0.7" />
      <g fill="#e8d8ff">
        <circle cx="32" cy="8.6" r="1.3" />
        <circle cx="26" cy="10.2" r="1" />
        <circle cx="38" cy="10.2" r="1" />
        <circle cx="20.4" cy="12.2" r="0.9" />
        <circle cx="43.6" cy="12.2" r="0.9" />
      </g>
      <g fill="#6d4a1c" opacity="0.7">
        <circle cx="25" cy="21" r="0.8" />
        <circle cx="32" cy="21" r="0.8" />
        <circle cx="39" cy="21" r="0.8" />
      </g>
      {/* floating crown shards */}
      <g fill={accent}>
        <path d="M18.4 18.6 l1.2 2.6 -1.2 2.6 -1.2-2.6 z" opacity="0.65" />
        <path d="M46.6 22.2 l1 2.2 -1 2.2 -1-2.2 z" opacity="0.5" />
        <path d="M48.8 16.8 l0.8 1.8 -0.8 1.8 -0.8-1.8 z" opacity="0.45" />
      </g>
    </g>
  );
}

function renderEnemyArt(type: EnemyType, uid: string, accent: string) {
  switch (type) {
    case 'thrall':
      return <ThrallArt uid={uid} accent={accent} />;
    case 'ghoul':
      return <GhoulArt uid={uid} accent={accent} />;
    case 'acolyte':
      return <AcolyteArt uid={uid} accent={accent} />;
    case 'golem':
      return <GolemArt uid={uid} accent={accent} />;
    case 'wraith':
      return <WraithArt uid={uid} accent={accent} />;
    case 'dreadknight':
      return <DreadknightArt uid={uid} accent={accent} />;
    case 'gravewarden':
      return <GravewardenArt uid={uid} accent={accent} />;
    case 'boneTyrant':
      return <BoneTyrantArt uid={uid} accent={accent} />;
    case 'paleMatriarch':
      return <PaleMatriarchArt uid={uid} accent={accent} />;
    case 'hollowKing':
      return <HollowKingArt uid={uid} accent={accent} />;
  }
}

export function EnemySigil({ type, size = 48, className, title, color }: EnemySigilProps) {
  const uid = `e${cleanId(useId())}`;
  const def = ENEMIES[type];
  const accent = color ?? def.color;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={cx('ff-sigil', 'ff-sigil--enemy', `ff-sigil--${type}`, def.isBoss && 'ff-sigil--boss', className)}
      focusable="false"
      {...a11y(title)}
    >
      <CoreDefs uid={uid} accent={accent} />
      <EnemyFrame uid={uid} accent={accent} boss={def.isBoss} />
      <g clipPath={`url(#${uid}-clip)`}>{renderEnemyArt(type, uid, accent)}</g>
      <circle cx="32" cy="32" r={def.isBoss ? 25.7 : 24.7} fill="none" stroke="#000" strokeOpacity="0.28" strokeWidth="0.8" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Ability medallions                                                  */
/* ------------------------------------------------------------------ */

function AstralFrame({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <clipPath id={`${uid}-clip`}>
          <circle cx="32" cy="32" r="24.5" />
        </clipPath>
      </defs>
      <circle cx="32" cy="32" r="29.2" fill={`url(#${uid}-bg)`} stroke="#c9a15b" strokeWidth="1.25" />
      <circle cx="32" cy="32" r="27" fill="none" stroke={accent} strokeOpacity="0.42" strokeWidth="0.8" />
      <circle cx="32" cy="32" r="25.3" fill="none" stroke={GOLD} strokeOpacity="0.3" strokeWidth="0.65" strokeDasharray="1.2 3" />
      <circle cx="32" cy="32" r="23.4" fill={`url(#${uid}-glow)`} />
      <g fill={`url(#${uid}-gold)`}>
        <path d="M32 0.6 L34.2 3 L32 5.4 L29.8 3 Z" />
        <path d="M32 58.6 L34.2 61 L32 63.4 L29.8 61 Z" />
        <path d="M0.6 32 L3 29.8 L5.4 32 L3 34.2 Z" />
        <path d="M58.6 32 L61 29.8 L63.4 32 L61 34.2 Z" />
      </g>
      <g stroke={accent} strokeOpacity="0.55" strokeWidth="1" strokeLinecap="round">
        <path d="M10.6 10.6 L12.4 12.4" />
        <path d="M53.4 10.6 L51.6 12.4" />
        <path d="M10.6 53.4 L12.4 51.6" />
        <path d="M53.4 53.4 L51.6 51.6" />
      </g>
    </g>
  );
}

function NovaArt({ uid, accent }: ArtProps) {
  const arms = [0, 60, 120, 180, 240, 300];
  return (
    <g>
      <defs>
        <radialGradient id={`${uid}-core`} cx="50%" cy="50%" r="52%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#c1efff" />
          <stop offset="1" stopColor={accent} stopOpacity="0.15" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="20.6" fill="none" stroke={ICE} strokeOpacity="0.35" strokeWidth="0.75" strokeDasharray="2 4" />
      <circle cx="32" cy="32" r="10.4" fill={accent} opacity="0.2" />
      {arms.map((deg) => {
        const [x1, y1] = polar(32, 32, 4.4, deg);
        const [x2, y2] = polar(32, 32, 17.6, deg);
        const [bx, by] = polar(32, 32, 10.8, deg);
        const [b1x, b1y] = polar(32, 32, 14.8, deg + 52);
        const [b2x, b2y] = polar(32, 32, 14.8, deg - 52);
        const [tx, ty] = polar(32, 32, 20, deg);
        return (
          <g key={deg}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={`url(#${uid}-accent)`} strokeWidth="2.2" strokeLinecap="round" />
            <line x1={bx} y1={by} x2={b1x} y2={b1y} stroke={ICE} strokeWidth="1.45" strokeLinecap="round" opacity="0.9" />
            <line x1={bx} y1={by} x2={b2x} y2={b2y} stroke={ICE} strokeWidth="1.45" strokeLinecap="round" opacity="0.9" />
            <circle cx={x2} cy={y2} r="1.6" fill="#f0fdff" />
            <path d={`M${tx} ${ty - 1.9} L${tx + 1.3} ${ty} L${tx} ${ty + 1.9} L${tx - 1.3} ${ty} Z`} fill={ICE} opacity="0.85" />
          </g>
        );
      })}
      {/* central snow-star */}
      <path d={starPath(32, 32, 6, 8.6, 3.2)} fill={`url(#${uid}-core)`} stroke="#ffffff" strokeOpacity="0.6" strokeWidth="0.6" />
      <path d="M32 24.6 L38.4 28.3 V35.7 L32 39.4 L25.6 35.7 V28.3 Z" fill="#0b2138" stroke="#c1efff" strokeWidth="1.2" />
      <path d="M32 27.2 L35.8 29.4 V33.8 L32 36 L28.2 33.8 V29.4 Z" fill={`url(#${uid}-accent)`} />
      <circle cx="32" cy="32" r="2.1" fill="#ffffff" />
      <g fill="#f0fdff">
        <circle cx="15.4" cy="42.6" r="1.1" opacity="0.85" />
        <circle cx="48.8" cy="20.6" r="0.9" opacity="0.7" />
        <circle cx="46.4" cy="45.2" r="1" opacity="0.75" />
        <circle cx="18.4" cy="19.4" r="0.8" opacity="0.65" />
      </g>
    </g>
  );
}

function StarfallArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <radialGradient id={`${uid}-core`} cx="50%" cy="44%" r="56%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.42" stopColor="#fff3c4" />
          <stop offset="1" stopColor={accent} stopOpacity="0.2" />
        </radialGradient>
        <linearGradient id={`${uid}-trail`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#ffd58d" stopOpacity="0.05" />
          <stop offset="0.5" stopColor="#ffd58d" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff6d6" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      {/* impact rings */}
      <g fill="none" stroke="#ffd58d">
        <ellipse cx="32" cy="45.4" rx="13.8" ry="4.2" opacity="0.35" strokeWidth="0.9" />
        <ellipse cx="32" cy="45.4" rx="8.6" ry="2.6" opacity="0.55" strokeWidth="0.9" />
        <ellipse cx="32" cy="45.4" rx="4.2" ry="1.2" opacity="0.8" strokeWidth="0.9" />
      </g>
      <circle cx="32" cy="45.4" r="7" fill="#ffb36b" opacity="0.28" />
      {/* comet tail sweeping back up-right */}
      <path d="M46.2 13.6 C40.2 17.2 36.2 22.4 33.6 29.4 C36.8 23.8 40.4 19.8 45 16.8 Z" fill={`url(#${uid}-trail)`} />
      <path d="M44.2 14.2 C39.4 17.6 36.4 22 34 27.6" fill="none" stroke="#fff3c4" strokeWidth="1.25" strokeLinecap="round" opacity="0.65" />
      <path d="M46.8 20.2 C43 22.2 40 25.8 37.4 30.4" fill="none" stroke="#ff9a62" strokeWidth="0.85" strokeLinecap="round" opacity="0.55" />
      {/* falling star */}
      <circle cx="32" cy="29.2" r="14.4" fill={accent} opacity="0.22" />
      <path d={starPath(32, 29.2, 8, 13.6, 4.1)} fill={`url(#${uid}-core)`} stroke="#fff6d6" strokeOpacity="0.7" strokeWidth="0.7" />
      <path d={starPath(32, 29.2, 4, 8.2, 2.4, -Math.PI / 4)} fill="#ffffff" opacity="0.95" />
      <circle cx="32" cy="29.2" r="2.8" fill="#ffffff" />
      {/* falling sparks & motes */}
      <g fill="#ffe9b8">
        <path d="M31 38.8 l1 2.2 2.2 1 -2.2 1 -1 2.2 -1-2.2 -2.2-1 2.2-1 z" opacity="0.9" />
        <circle cx="39" cy="39.6" r="1.1" opacity="0.8" />
        <circle cx="25" cy="40.4" r="0.9" opacity="0.75" />
        <circle cx="44.6" cy="32.2" r="1" opacity="0.8" />
        <circle cx="19.4" cy="30.6" r="1.1" opacity="0.7" />
        <circle cx="22.4" cy="19.2" r="0.9" opacity="0.6" />
        <circle cx="48.2" cy="38.4" r="0.8" opacity="0.7" />
      </g>
    </g>
  );
}

function RallyArt({ uid, accent }: ArtProps) {
  return (
    <g>
      <defs>
        <linearGradient id={`${uid}-horn`} x1="0.15" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#fff6dc" />
          <stop offset="0.32" stopColor="#ffd58d" />
          <stop offset="0.66" stopColor="#e99a54" />
          <stop offset="1" stopColor="#8c4a2a" />
        </linearGradient>
        <linearGradient id={`${uid}-ribbon`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb36b" />
          <stop offset="1" stopColor="#b04a35" />
        </linearGradient>
      </defs>
      {/* rising sun rays */}
      <g stroke="#ffd58d" strokeOpacity="0.48" strokeWidth="1.1" strokeLinecap="round">
        {Array.from({ length: 12 }).map((_, i) => {
          const deg = i * 30;
          const [x1, y1] = polar(32, 32, i % 2 === 0 ? 18.4 : 19.8, deg);
          const [x2, y2] = polar(32, 32, i % 2 === 0 ? 23.6 : 22.2, deg);
          return <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} />;
        })}
      </g>
      <circle cx="32" cy="32" r="17.6" fill={accent} opacity="0.16" />
      {/* ribbons */}
      <path d="M32.6 40.4 C37.6 42.2 42.2 45.4 45.4 49" fill="none" stroke={`url(#${uid}-ribbon)`} strokeWidth="2.3" strokeLinecap="round" />
      <path d="M30.8 42.6 C34.2 44.6 36.8 47 38.6 50" fill="none" stroke="#ff9a62" strokeWidth="1.2" strokeLinecap="round" opacity="0.75" />
      {/* warhorn */}
      <path
        d="M45.6 16.8 C37.4 19.4 29.6 23.2 22.4 28.6 C19 31 16.8 34.4 16.2 38.4 C15.6 42.6 17.4 46.6 21 49.4 C29.6 47.4 37.8 40 43.8 30.8 C45.8 27.4 47.4 24 48.8 20.4 Z"
        fill={`url(#${uid}-horn)`}
        stroke="#6d3b22"
        strokeWidth="0.9"
      />
      {/* bell opening */}
      <ellipse cx="18.8" cy="43.8" rx="3.1" ry="7.2" transform="rotate(-22 18.8 43.8)" fill="#33180f" stroke="#ffe9b8" strokeWidth="1.15" />
      <ellipse cx="19.1" cy="43.8" rx="1.7" ry="4.8" transform="rotate(-22 19.1 43.8)" fill="#ff9a62" opacity="0.55" />
      {/* bands */}
      <path d="M40.6 18.2 L45.8 21.8 L44.2 25.4 L39 21.8 Z" fill="#fff3c4" opacity="0.78" />
      <path d="M24 27.6 C22.6 30.8 21.8 34.6 22.2 38.4 L25.8 38.8 C25.4 35 26.2 31.4 28 28.8 Z" fill="#fff3c4" opacity="0.55" />
      {/* mouthpiece */}
      <path d="M44.2 16.2 L49 19.8 L48 23.8 L43.2 20.2 Z" fill="#ffe3ad" stroke="#6d3b22" strokeWidth="0.8" />
      <ellipse cx="47.6" cy="19.8" rx="1.4" ry="2" transform="rotate(-34 47.6 19.8)" fill="#2d1a11" />
      {/* horn highlight & rune */}
      <path d="M43.2 19.6 C36.4 22.4 30.4 26.2 25.4 30.8" fill="none" stroke="#fff9e8" strokeOpacity="0.65" strokeWidth="1.25" strokeLinecap="round" />
      <path d="M35.6 28 L33.2 33.6 M35.4 30.2 L38.2 29.4 M36 31.6 L38 34.2" fill="none" stroke="#7d4a1f" strokeOpacity="0.75" strokeWidth="1.1" strokeLinecap="round" />
      {/* sound arcs */}
      <g fill="none" stroke="#ffe3ad" strokeOpacity="0.6" strokeWidth="1.1" strokeLinecap="round">
        <path d="M13.8 32.6 C11 35.4 10.4 39 11.6 42.4" />
        <path d="M9.6 30.6 C6.4 35.2 6.6 40.6 9.4 44.8" />
      </g>
      {/* flying embers */}
      <g fill="#ffe3ad">
        <path d="M43.6 30.4 l0.9 2 2 0.9 -2 0.9 -0.9 2 -0.9-2 -2-0.9 2-0.9 z" opacity="0.9" />
        <circle cx="48.2" cy="28.2" r="1" opacity="0.8" />
        <circle cx="27.8" cy="17.8" r="1" opacity="0.7" />
        <circle cx="14.2" cy="25.4" r="0.9" opacity="0.6" />
      </g>
    </g>
  );
}

function renderAbilityArt(type: AbilityId, uid: string, accent: string) {
  switch (type) {
    case 'nova':
      return <NovaArt uid={uid} accent={accent} />;
    case 'starfall':
      return <StarfallArt uid={uid} accent={accent} />;
    case 'rally':
      return <RallyArt uid={uid} accent={accent} />;
  }
}

export function AbilitySigil({ type, size = 48, className, title, color }: AbilitySigilProps) {
  const uid = `a${cleanId(useId())}`;
  const accent = color ?? ABILITIES[type].color;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={cx('ff-sigil', 'ff-sigil--ability', `ff-sigil--${type}`, className)}
      focusable="false"
      {...a11y(title)}
    >
      <CoreDefs uid={uid} accent={accent} />
      <AstralFrame uid={uid} accent={accent} />
      <g clipPath={`url(#${uid}-clip)`}>{renderAbilityArt(type, uid, accent)}</g>
      <circle cx="32" cy="32" r="24.5" fill="none" stroke="#000" strokeOpacity="0.25" strokeWidth="0.8" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Frostfall crest — brand mark & chapter medallion                    */
/* ------------------------------------------------------------------ */

export function FrostfallCrest({ size = 48, className, title }: SigilProps) {
  const uid = `c${cleanId(useId())}`;
  const accent = '#8fe4ff';
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={cx('ff-sigil', 'ff-sigil--crest', className)}
      focusable="false"
      {...a11y(title)}
    >
      <CoreDefs uid={uid} accent={accent} />
      <defs>
        <clipPath id={`${uid}-clip`}>
          <circle cx="32" cy="32" r="27.2" />
        </clipPath>
        <linearGradient id={`${uid}-mtn`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2b4f74" />
          <stop offset="1" stopColor="#0b1a2e" />
        </linearGradient>
        <linearGradient id={`${uid}-mtn2`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#183450" />
          <stop offset="1" stopColor="#07121f" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="29.6" fill={`url(#${uid}-bg)`} stroke="#f4c978" strokeWidth="1.45" />
      <circle cx="32" cy="32" r="27.3" fill="none" stroke="#f4c978" strokeOpacity="0.42" strokeWidth="0.7" />
      <g clipPath={`url(#${uid}-clip)`}>
        <circle cx="32" cy="32" r="27" fill={`url(#${uid}-glow)`} />
        {/* aurora ribbons */}
        <path d="M8 24 C17 13 28 15 35 20 C41 24 48 22 55 15" fill="none" stroke="#72d5fb" strokeOpacity="0.38" strokeWidth="3" strokeLinecap="round" />
        <path d="M8 20 C18 10 27 12 34 17 C41 21 48 19 56 11" fill="none" stroke="#a5e8ff" strokeOpacity="0.22" strokeWidth="1.6" />
        <path d="M28 12 C33 8 42 8 47 12" fill="none" stroke="#f4c978" strokeOpacity="0.28" strokeWidth="1" />
        {/* mountain ridges */}
        <path d="M9 45 L18 34.6 L24 39.2 L32 28 L40.2 38.8 L46 34 L55 45 Z" fill={`url(#${uid}-mtn)`} />
        <path d="M9 45 L19.8 38.4 L25.6 42 L34 33.2 L42.8 42.8 L47 40 L55 45 Z" fill={`url(#${uid}-mtn2)`} opacity="0.92" />
        <path d="M32 28 L35 32.2 L32 31.3 L29 32.2 Z" fill="#e3f7ff" opacity="0.55" />
        {/* citadel */}
        <path d="M27.4 44.2 V24.8 L32 14.6 L36.6 24.8 V44.2 Z" fill="#091426" stroke="#c1efff" strokeOpacity="0.62" strokeWidth="0.8" />
        <path d="M21.2 44.2 V32.4 L23.4 29 L25.6 32.4 V44.2 Z" fill="#0c1c32" stroke="#a5e8ff" strokeOpacity="0.5" strokeWidth="0.7" />
        <path d="M38.4 44.2 V31.2 L41.2 27.4 L44 31.2 V44.2 Z" fill="#0c1c32" stroke="#a5e8ff" strokeOpacity="0.5" strokeWidth="0.7" />
        <path d="M25 44.2 V36.6 H39 V44.2 Z" fill="#0b182b" />
        <path d="M32 14.6 L36.6 24.8 V44.2" fill="none" stroke="#e3f7ff" strokeOpacity="0.22" strokeWidth="0.8" />
        <g fill="#ffd58d">
          <rect x="31.2" y="29.4" width="1.6" height="3.2" rx="0.7" />
          <rect x="31.2" y="36.6" width="1.6" height="2.6" rx="0.6" />
          <rect x="22.6" y="36.2" width="1.4" height="2.4" rx="0.5" />
          <rect x="40.8" y="35.4" width="1.4" height="2.6" rx="0.5" />
        </g>
        {/* guiding star crown */}
        <circle cx="32" cy="13.4" r="8.4" fill={accent} opacity="0.26" />
        <path d={starPath(32, 13.4, 8, 8.2, 2.4)} fill={`url(#${uid}-ice)`} stroke="#ffffff" strokeOpacity="0.75" strokeWidth="0.55" />
        <circle cx="32" cy="13.4" r="1.8" fill="#ffffff" />
        {/* crescent moon */}
        <path d="M19.4 13.4 C15.4 14.8 13.4 18.8 14.4 23 C15.4 26.6 18.6 28.8 22.2 28.4 C18.8 27 16.8 24 17 20.4 C17.2 17.8 18 15.4 19.4 13.4 Z" fill="#ffe3ad" opacity="0.85" />
        {/* snow dust */}
        <g fill="#e3f7ff">
          <circle cx="11.4" cy="31" r="0.8" opacity="0.65" />
          <circle cx="13.4" cy="17.6" r="0.8" opacity="0.6" />
          <circle cx="50.4" cy="21.6" r="0.9" opacity="0.7" />
          <circle cx="52.4" cy="35.6" r="0.8" opacity="0.6" />
          <circle cx="45" cy="28" r="0.7" opacity="0.55" />
          <circle cx="18" cy="48.4" r="0.7" opacity="0.5" />
        </g>
        {/* heraldic ribbon */}
        <path d="M17.2 46.6 Q32 51.8 46.8 46.6 L45 52.2 Q32 57.2 19 52.2 Z" fill={`url(#${uid}-gold)`} stroke="#5b3c14" strokeWidth="0.7" />
        <path d="M21 48.6 Q32 52.6 43 48.6" fill="none" stroke="#fff6dc" strokeOpacity="0.55" strokeWidth="0.7" />
        <path d="M32 48.4 L34.6 50.6 L32 52.8 L29.4 50.6 Z" fill="#0d1b30" stroke="#ffe9b8" strokeWidth="0.7" />
      </g>
      <g fill="#f4c978">
        <path d="M32 0.7 L34.3 3.1 L32 5.5 L29.7 3.1 Z" />
        <path d="M32 58.5 L34.3 60.9 L32 63.3 L29.7 60.9 Z" />
        <path d="M0.7 32 L3.1 29.7 L5.5 32 L3.1 34.3 Z" />
        <path d="M58.5 32 L60.9 29.7 L63.3 32 L60.9 34.3 Z" />
      </g>
      <circle cx="32" cy="32" r="27.3" fill="none" stroke="#ffffff" strokeOpacity="0.08" />
    </svg>
  );
}

/** Alias retained for callers that prefer the shorter brand name. */
export const BrandSigil = FrostfallCrest;
