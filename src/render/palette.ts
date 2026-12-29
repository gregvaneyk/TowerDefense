/**
 * Frostfall renderer — biome palettes and colour helpers.
 *
 * Every biome shares the same "moonlit frozen north" family but shifts its
 * temperature: Frostgate is glacial teal, Sundered Reach is twilight violet,
 * the Hollow Crown is an eclipsed plum-black, the Drowned Abbey is moonlit
 * sea-green, Cinderforge burns in ash and ember, and the Riven Sky opens in
 * astral indigo. All art is original and
 * generated procedurally from these palettes.
 */
import type { Biome } from '../game/types';

export interface BiomePalette {
  /** Ground (snow field) tones, lightest to deepest. */
  snowHi: string;
  snowLight: string;
  snowMid: string;
  snowShadow: string;
  groundTop: string;
  groundMid: string;
  groundBottom: string;
  /** Exposed frozen earth / stone shelf. */
  earth: string;
  /** Pine forest. */
  pineDark: string;
  pineMid: string;
  pineLight: string;
  pineTip: string;
  pineSnow: string;
  /** Boulders and ruins. */
  rockHi: string;
  rockLight: string;
  rockMid: string;
  rockDark: string;
  rockDeep: string;
  /** Frozen water. */
  iceHi: string;
  iceLight: string;
  iceMid: string;
  iceDark: string;
  iceDeep: string;
  /** The old road. */
  roadEdge: string;
  roadLight: string;
  roadMid: string;
  roadDark: string;
  roadDeep: string;
  roadStoneA: string;
  roadStoneB: string;
  roadStoneC: string;
  roadStoneD: string;
  /** Light & atmosphere. */
  aurora: [string, string, string];
  auroraAlpha: number;
  fog: string;
  warm: string;
  spirit: string;
  accent: string;
  vignette: string;
  /** Wall / gate masonry. */
  wallHi: string;
  wallMid: string;
  wallDark: string;
}

export const BIOMES: Record<Biome, BiomePalette> = {
  glacier: {
    snowHi: '#f2fbff',
    snowLight: '#bcd9ec',
    snowMid: '#7d9fbb',
    snowShadow: '#3c5b7a',
    groundTop: '#233f5d',
    groundMid: '#142a44',
    groundBottom: '#081627',
    earth: '#16283a',
    pineDark: '#0a2029',
    pineMid: '#113638',
    pineLight: '#1e5350',
    pineTip: '#8fc3c8',
    pineSnow: '#eaf6fd',
    rockHi: '#c5d5e4',
    rockLight: '#8ea3b7',
    rockMid: '#526779',
    rockDark: '#283a4d',
    rockDeep: '#111d2c',
    iceHi: '#d4f4ff',
    iceLight: '#82cfe6',
    iceMid: '#357f9e',
    iceDark: '#123a54',
    iceDeep: '#071f33',
    roadEdge: '#c7dfec',
    roadLight: '#869fb4',
    roadMid: '#51687f',
    roadDark: '#33475d',
    roadDeep: '#1a2839',
    roadStoneA: '#6f8599',
    roadStoneB: '#5c7288',
    roadStoneC: '#4a5f75',
    roadStoneD: '#7e93a6',
    aurora: ['#57e6c0', '#6fb2ff', '#c6a6ff'],
    auroraAlpha: 0.3,
    fog: '#a9d3e8',
    warm: '#ffb264',
    spirit: '#6fe9e0',
    accent: '#7dd3fc',
    vignette: '#030812',
    wallHi: '#b8cadb',
    wallMid: '#6d8299',
    wallDark: '#2b3d52',
  },
  twilight: {
    snowHi: '#f5efff',
    snowLight: '#cdc6ec',
    snowMid: '#8e88ba',
    snowShadow: '#464273',
    groundTop: '#302a56',
    groundMid: '#1c1b3d',
    groundBottom: '#0a0a1e',
    earth: '#1e1b38',
    pineDark: '#10152e',
    pineMid: '#1b2646',
    pineLight: '#304068',
    pineTip: '#a7b3dc',
    pineSnow: '#f0e9ff',
    rockHi: '#d1c8ee',
    rockLight: '#9d94c8',
    rockMid: '#60568f',
    rockDark: '#312a55',
    rockDeep: '#16122b',
    iceHi: '#f0e7ff',
    iceLight: '#a99cec',
    iceMid: '#5a54ac',
    iceDark: '#27265f',
    iceDeep: '#101033',
    roadEdge: '#d7cfef',
    roadLight: '#9990c0',
    roadMid: '#5d5588',
    roadDark: '#3a3464',
    roadDeep: '#211d42',
    roadStoneA: '#7d75a6',
    roadStoneB: '#686092',
    roadStoneC: '#514a7b',
    roadStoneD: '#8f86b8',
    aurora: ['#b58cff', '#ff96d8', '#6fd2ff'],
    auroraAlpha: 0.32,
    fog: '#c0b3ec',
    warm: '#ffae7c',
    spirit: '#9fb4ff',
    accent: '#c4b5fd',
    vignette: '#05051a',
    wallHi: '#c9bfe2',
    wallMid: '#7d72a2',
    wallDark: '#352d59',
  },
  eclipse: {
    snowHi: '#f4e6f7',
    snowLight: '#d3b9dc',
    snowMid: '#927ba6',
    snowShadow: '#4d3d63',
    groundTop: '#35203f',
    groundMid: '#1e132c',
    groundBottom: '#090713',
    earth: '#1d142a',
    pineDark: '#0b141d',
    pineMid: '#152431',
    pineLight: '#27394a',
    pineTip: '#9b9fb8',
    pineSnow: '#f0dff5',
    rockHi: '#d9c6e4',
    rockLight: '#a48ab6',
    rockMid: '#665078',
    rockDark: '#33283f',
    rockDeep: '#171120',
    iceHi: '#f6e2ff',
    iceLight: '#c79ae8',
    iceMid: '#7549a6',
    iceDark: '#3b2862',
    iceDeep: '#1b1236',
    roadEdge: '#dccae2',
    roadLight: '#a58cb8',
    roadMid: '#655078',
    roadDark: '#423456',
    roadDeep: '#241c33',
    roadStoneA: '#86729a',
    roadStoneB: '#715e84',
    roadStoneC: '#5a4a6c',
    roadStoneD: '#9884aa',
    aurora: ['#ff86cf', '#9f7cff', '#ffb47a'],
    auroraAlpha: 0.3,
    fog: '#cda8dd',
    warm: '#ff9f6c',
    spirit: '#d7a1ff',
    accent: '#f0abfc',
    vignette: '#06040e',
    wallHi: '#d2bcdd',
    wallMid: '#816a96',
    wallDark: '#3a2d4a',
  },
  drowned: {
    snowHi: '#f3f5e8',
    snowLight: '#c7d5c4',
    snowMid: '#8aa298',
    snowShadow: '#3f5c5d',
    groundTop: '#1c3b3d',
    groundMid: '#102a2e',
    groundBottom: '#061519',
    earth: '#152c2b',
    pineDark: '#071f20',
    pineMid: '#0f302f',
    pineLight: '#1e4c45',
    pineTip: '#a9ccb5',
    pineSnow: '#f2efd9',
    rockHi: '#d2d7c4',
    rockLight: '#99a897',
    rockMid: '#5e7068',
    rockDark: '#2d403e',
    rockDeep: '#132222',
    iceHi: '#f0fce9',
    iceLight: '#95d8c5',
    iceMid: '#3b918d',
    iceDark: '#164d56',
    iceDeep: '#082b36',
    roadEdge: '#dbd7b9',
    roadLight: '#a7a289',
    roadMid: '#6d7064',
    roadDark: '#444c48',
    roadDeep: '#212c2c',
    roadStoneA: '#8e927f',
    roadStoneB: '#787e6e',
    roadStoneC: '#646b5e',
    roadStoneD: '#9ea28e',
    aurora: ['#5fe6b8', '#78d8ff', '#f4d795'],
    auroraAlpha: 0.29,
    fog: '#a7d4c6',
    warm: '#ffc46f',
    spirit: '#84f0d0',
    accent: '#7fe3cf',
    vignette: '#031012',
    wallHi: '#cdd2be',
    wallMid: '#7b8a80',
    wallDark: '#334846',
  },
  ember: {
    snowHi: '#f3e8dc',
    snowLight: '#cbb8a6',
    snowMid: '#927c71',
    snowShadow: '#4d3a38',
    groundTop: '#3c2525',
    groundMid: '#251617',
    groundBottom: '#10090b',
    earth: '#251818',
    pineDark: '#170f0e',
    pineMid: '#2b1915',
    pineLight: '#48281a',
    pineTip: '#dda069',
    pineSnow: '#f2d9bc',
    rockHi: '#d9c3b2',
    rockLight: '#ad9082',
    rockMid: '#715852',
    rockDark: '#3c2c2c',
    rockDeep: '#1d1314',
    iceHi: '#fff1c7',
    iceLight: '#ffc15d',
    iceMid: '#e66c30',
    iceDark: '#8d2b1e',
    iceDeep: '#431214',
    roadEdge: '#e5c8a8',
    roadLight: '#ac9178',
    roadMid: '#705c4d',
    roadDark: '#463931',
    roadDeep: '#261d1a',
    roadStoneA: '#8e7a68',
    roadStoneB: '#786658',
    roadStoneC: '#625247',
    roadStoneD: '#a08b78',
    aurora: ['#ff8c5a', '#ffc76b', '#b75cff'],
    auroraAlpha: 0.26,
    fog: '#dba994',
    warm: '#ffb24f',
    spirit: '#ffa078',
    accent: '#ffad78',
    vignette: '#0b0506',
    wallHi: '#dabca3',
    wallMid: '#8b6b58',
    wallDark: '#412f29',
  },
  astral: {
    snowHi: '#f1f0ff',
    snowLight: '#c0c6eb',
    snowMid: '#868eba',
    snowShadow: '#3f4575',
    groundTop: '#1c2050',
    groundMid: '#0f1336',
    groundBottom: '#05081c',
    earth: '#111432',
    pineDark: '#0a0d2a',
    pineMid: '#161b45',
    pineLight: '#283264',
    pineTip: '#b3c7ff',
    pineSnow: '#e9ecff',
    rockHi: '#d7d8f5',
    rockLight: '#a5aadb',
    rockMid: '#656ea8',
    rockDark: '#333c6f',
    rockDeep: '#171c3d',
    iceHi: '#f0fdff',
    iceLight: '#8ee9f5',
    iceMid: '#38a0c6',
    iceDark: '#14547d',
    iceDeep: '#082944',
    roadEdge: '#d7ddff',
    roadLight: '#9ca7d8',
    roadMid: '#616ca4',
    roadDark: '#3c4577',
    roadDeep: '#1d2349',
    roadStoneA: '#818cbe',
    roadStoneB: '#6d78a9',
    roadStoneC: '#596492',
    roadStoneD: '#98a2d0',
    aurora: ['#ff8fe6', '#8fe8ff', '#ffe08f'],
    auroraAlpha: 0.3,
    fog: '#b8baf2',
    warm: '#ffcf85',
    spirit: '#a0f2ff',
    accent: '#a9b8ff',
    vignette: '#03051a',
    wallHi: '#cfd2f3',
    wallMid: '#7c82b7',
    wallDark: '#363b68',
  },};

/* ------------------------------------------------------------------ */
/* Colour utilities                                                    */
/* ------------------------------------------------------------------ */

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  if (!Number.isFinite(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `rgba(r,g,b,a)` from a hex colour. */
export function alpha(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

function toHex2(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

export function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return `#${toHex2(ar + (br - ar) * t)}${toHex2(ag + (bg - ag) * t)}${toHex2(ab + (bb - ab) * t)}`;
}

export function mixAlpha(a: string, b: string, t: number, a2: number): string {
  return alpha(mixHex(a, b, t), a2);
}

/** Shared UI accent colours used by rings, ghosts and indicators. */
export const UI = {
  frost: '#9fe6ff',
  frostStrong: '#e8fbff',
  valid: '#8ff0c4',
  invalid: '#ff7a7a',
  gold: '#ffd98a',
  goldStrong: '#ffe9b8',
  danger: '#ff6b6b',
  violet: '#d3a8ff',
  jade: '#8bf2c2',
  spirit: '#9fe0ff',
  ink: '#050811',
} as const;

export const SCHOOL_COLORS = {
  physical: '#fff1d6',
  magic: '#b8e7ff',
  true: '#ffe08f',
} as const;

export const TOWER_GLOW: Record<string, string> = {
  ranger: '#8ee6a8',
  mortar: '#ff9a62',
  frost: '#7fd8ff',
  storm: '#8ab8ff',
  hex: '#c49bff',
  ward: '#f4c56a',
};
