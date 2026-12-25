/**
 * Frostfall — original procedural score.
 *
 * Six modes, each an original composition written for this game (no existing
 * melodies or copyrighted material). The scheduler works in whole bars with a
 * look-ahead window, so loops are seamless (the bar grid is continuous audio
 * time) and transitions crossfade per-session output gains.
 *
 * Key centre is D minor for the dark modes, with a Picardy resolution to
 * D major for victory. The "Last Light" motif (D–A–F–E–D …) is quoted in the
 * menu bells, the battle horn, the victory horn and echoed in the defeat
 * lament, so all six cues feel like one world.
 */

import { mulberry32 } from './dsp';
import {
  makeVoiceBus,
  playBell,
  playBass,
  playBrassSwell,
  playChoir,
  playDrum,
  playLead,
  playNoise,
  playPad,
  playPluck,
  playSpiccato,
  startWind,
  type ChoirVowel,
  type DrumKind,
  type LeadOpts,
  type SharedBuffers,
  type VoiceBus,
  type WindHandle,
} from './synth';
import type { MusicMode } from './types';

/* -------------------------------------------------------------------------- */
/* Scheduler types & constants                                                */
/* -------------------------------------------------------------------------- */

export interface BarCtx {
  bus: VoiceBus;
  /** Absolute bar index, monotonic from 0. */
  bar: number;
  /** AudioContext time at which the bar starts. */
  t: number;
  /** Seconds per beat. */
  beat: number;
  /** Seconds per bar. */
  barDur: number;
  rng: () => number;
}

type BarScheduler = (c: BarCtx) => void;

interface MusicDef {
  bpm: number;
  beatsPerBar: number;
  barsPerLoop: number;
  /** Fade-in used when this mode becomes the sounding session. */
  fadeIn: number;
  /** Default fade-out used when another mode replaces it. */
  fadeOut: number;
  /**
   * Session output trim (per-mode mix gain) applied before the music bus, so
   * the six scores sit at a comparable perceived loudness at the same slider
   * value. Tuned with an analyser in Chrome (see docs/AUDIO_NOTES.md).
   */
  gain: number;
  wind?: { level: number; cutoff: number };
  scheduleBar: BarScheduler;
}

/** How far ahead of AudioContext.currentTime the scheduler places notes. */
export const LOOKAHEAD_SECONDS = 1.15;
const SCHEDULER_INTERVAL_MS = 80;
const START_DELAY_SECONDS = 0.12;

/** Tempo / structure metadata (used by docs and tests). */
export interface MusicScoreMeta {
  bpm: number;
  beatsPerBar: number;
  barsPerLoop: number;
  loopSeconds: number;
}

export const MUSIC_SCORE_META: Readonly<Record<MusicMode, MusicScoreMeta>> = {
  menu: { bpm: 54, beatsPerBar: 4, barsPerLoop: 8, loopSeconds: (60 / 54) * 4 * 8 },
  campaign: { bpm: 72, beatsPerBar: 4, barsPerLoop: 8, loopSeconds: (60 / 72) * 4 * 8 },
  battle: { bpm: 100, beatsPerBar: 4, barsPerLoop: 16, loopSeconds: (60 / 100) * 4 * 16 },
  boss: { bpm: 126, beatsPerBar: 4, barsPerLoop: 16, loopSeconds: (60 / 126) * 4 * 16 },
  victory: { bpm: 76, beatsPerBar: 4, barsPerLoop: 8, loopSeconds: (60 / 76) * 4 * 8 },
  defeat: { bpm: 52, beatsPerBar: 4, barsPerLoop: 8, loopSeconds: (60 / 52) * 4 * 8 },
};

/* -------------------------------------------------------------------------- */
/* Small composition helpers                                                  */
/* -------------------------------------------------------------------------- */

function loopBar(bar: number, barsPerLoop: number): number {
  return ((bar % barsPerLoop) + barsPerLoop) % barsPerLoop;
}

function at(c: BarCtx, beat: number): number {
  return c.t + beat * c.beat;
}

function panFor(beat: number, spread = 0.2): number {
  return (beat * 5) % 2 < 1 ? -spread : spread;
}

/** Glassy bell helper: gently alternates pan and always sends a little reverb. */
function bell(c: BarCtx, beat: number, note: string, velocity = 0.5, decay = 2.9, pan = panFor(beat), rev = 0.56): void {
  playBell(c.bus, at(c, beat), note, { velocity, decay, pan, rev });
}

/** Lyre/harp pluck helper. */
function pluck(c: BarCtx, beat: number, note: string, velocity = 0.5, decay = 1.25, pan = panFor(beat, 0.27), rev = 0.32): void {
  playPluck(c.bus, at(c, beat), note, { velocity, decay, brightness: 5.6, pan, rev });
}

function drum(c: BarCtx, beat: number, kind: DrumKind, velocity: number, pan = 0, rev = 0.14): void {
  playDrum(c.bus, at(c, beat), kind, { velocity, pan, rev });
}

/** Horn lead note given in beats. */
function horn(c: BarCtx, beat: number, note: string, beats: number, velocity = 0.6, extra: LeadOpts = {}): void {
  playLead(c.bus, at(c, beat), note, Math.max(0.08, beats * c.beat), { velocity, shape: 'horn', rev: 0.42, pan: 0.04, ...extra });
}

/** Bowed string lead note given in beats. */
function bowed(c: BarCtx, beat: number, note: string, beats: number, velocity = 0.62, extra: LeadOpts = {}): void {
  playLead(c.bus, at(c, beat), note, Math.max(0.08, beats * c.beat), { velocity, shape: 'string', rev: 0.5, pan: 0.02, ...extra });
}

function choir(
  c: BarCtx,
  beat: number,
  notes: string[],
  beats: number,
  velocity = 0.4,
  vowel: ChoirVowel = 'ooh',
  attack = 1.5,
  release = 2.0,
  rev = 0.66,
): void {
  playChoir(c.bus, at(c, beat), notes, Math.max(0.1, beats * c.beat), { velocity, vowel, attack, release, rev, brightness: 1700 });
}

function spiccato(c: BarCtx, beat: number, note: string, velocity: number, dur: number, pan = 0, rev = 0.26): void {
  playSpiccato(c.bus, at(c, beat), note, { velocity, dur, cutoff: 1750, pan, rev });
}

/* ========================================================================== */
/* MENU — "The Long Watch" (54 BPM, 8 bars ≈ 35.6 s)                           */
/* ========================================================================== */

const MENU_PAD: string[][] = [
  ['D2', 'A2', 'D3', 'F3', 'A3', 'E4'],
  ['D2', 'A2', 'D3', 'F3', 'A3'],
  ['Bb2', 'F3', 'Bb3', 'D4', 'A4'],
  ['Bb2', 'F3', 'Bb3', 'D4', 'A4'],
  ['G2', 'D3', 'G3', 'Bb3', 'D4', 'A4'],
  ['G2', 'D3', 'G3', 'Bb3', 'D4'],
  ['A2', 'E3', 'A3', 'D4', 'G4'],
  ['A2', 'E3', 'A3', 'D4', 'G4'],
];
const MENU_PAD_A7 = ['A2', 'E3', 'A3', 'G3', 'C#4'];
const MENU_ROOTS = ['D2', 'D2', 'Bb2', 'Bb2', 'G2', 'G2', 'A2', 'A2'];

/** The "Last Light" lament, carried by glass bells: D A F E | D C A | Bb D F E | D C Bb | ... */
const MENU_BELLS: Array<Array<[number, string, number?]>> = [
  [[0, 'D5', 0.64], [1.5, 'A5', 0.52], [2.5, 'F5', 0.5], [3.25, 'E5', 0.46]],
  [[0, 'D5', 0.58], [2.0, 'C5', 0.48], [3.0, 'A4', 0.5]],
  [[0, 'Bb4', 0.52], [1.0, 'D5', 0.5], [2.0, 'F5', 0.52], [3.5, 'E5', 0.44]],
  [[0, 'D5', 0.58], [2.0, 'C5', 0.48], [3.0, 'Bb4', 0.48]],
  [[0, 'G4', 0.5], [1.0, 'Bb4', 0.48], [2.0, 'D5', 0.52], [3.5, 'C5', 0.44]],
  [[0, 'Bb4', 0.5], [1.5, 'A4', 0.46], [2.0, 'G4', 0.48]],
  [[0, 'A4', 0.5], [1.0, 'D5', 0.54], [2.0, 'E5', 0.52], [3.5, 'D5', 0.46]],
  [[0, 'C#5', 0.5], [2.0, 'E5', 0.48], [3.0, 'A4', 0.44]],
];

const MENU_PLUCKS: Array<Array<[number, string]>> = [
  [[0, 'D4'], [1.0, 'F4'], [2.0, 'A4'], [3.0, 'E4']],
  [[0, 'D4'], [1.0, 'A3'], [1.5, 'F4'], [2.5, 'D4']],
  [[0, 'Bb3'], [0.5, 'F4'], [1.5, 'D4'], [2.5, 'A4'], [3.25, 'F4']],
  [[0, 'Bb3'], [1.0, 'D4'], [1.75, 'F4'], [2.5, 'A4']],
  [[0, 'G3'], [0.75, 'D4'], [1.5, 'Bb3'], [2.25, 'A4'], [3.0, 'G4']],
  [[0, 'G3'], [1.0, 'Bb3'], [2.0, 'D4'], [2.75, 'A4']],
  [[0, 'A3'], [0.75, 'E4'], [1.5, 'D4'], [2.25, 'G4'], [3.0, 'E4']],
  [[0, 'A3'], [1.0, 'C#4'], [1.75, 'E4'], [2.5, 'G4'], [3.0, 'A4']],
];

function scheduleMenu(c: BarCtx): void {
  const k = loopBar(c.bar, 8);

  // Dark string pad — split the final bar A7sus4 -> A7 to pull the loop home.
  if (k === 7) {
    playPad(c.bus, c.t, MENU_PAD[7], 2 * c.beat, { kind: 'dark', level: 0.175, attack: 0.7, release: 1.7, cutoff: 520, rev: 0.42 });
    playPad(c.bus, at(c, 2), MENU_PAD_A7, 2 * c.beat, { kind: 'dark', level: 0.175, attack: 0.6, release: 1.9, cutoff: 560, rev: 0.42 });
  } else {
    playPad(c.bus, c.t, MENU_PAD[k], c.barDur, { kind: 'dark', level: 0.175, attack: 1.5, release: 2.1, cutoff: 540, rev: 0.42 });
  }

  // Open-fifth drone + low pedal that span the whole 8-bar loop.
  if (k === 0) {
    playPad(c.bus, c.t, ['D3', 'A3', 'D4'], c.barDur * 8 - 0.4, {
      kind: 'dark', level: 0.105, attack: 3.0, release: 3.0, cutoff: 380, rev: 0.36, movement: 0.25,
    });
    playBass(c.bus, c.t, 'D2', c.barDur * 8 - 0.5, { shape: 'sustain', velocity: 0.4, attack: 2.4, release: 2.6, cutoff: 170, rev: 0.08 });
    playBass(c.bus, c.t, 'A2', c.barDur * 8 - 0.5, { shape: 'sustain', velocity: 0.2, attack: 3.0, release: 2.6, cutoff: 200, rev: 0.1 });
  }

  // Warm bass support under each chord.
  playBass(c.bus, at(c, 0), MENU_ROOTS[k], 3.4 * c.beat, { shape: 'sustain', velocity: 0.46, attack: 0.4, release: 1.3, cutoff: 190, rev: 0.08 });
  if (k === 7) playBass(c.bus, at(c, 2), 'A2', 1.7 * c.beat, { shape: 'sustain', velocity: 0.42, attack: 0.3, release: 1.1, cutoff: 200, rev: 0.08 });

  // Distant choir: Bb bars (D–F–A = 3rd/5th/maj7) and the A7sus4 -> A7 turn.
  if (k === 2) {
    choir(c, 0, ['D4', 'F4', 'A4'], 7.4, 0.44, 'ooh', 2.2, 2.4, 0.68);
  }
  if (k === 6) {
    choir(c, 0, ['E4', 'A4', 'D5'], 3.6, 0.38, 'oh', 1.5, 1.8, 0.66);
  }
  if (k === 7) {
    choir(c, 2, ['C#4', 'E4', 'A4'], 2.1, 0.36, 'oh', 0.8, 1.9, 0.66);
  }

  // Sparse lyre.
  MENU_PLUCKS[k].forEach(([beat, note], i) => {
    pluck(c, beat, note, i === 0 ? 0.55 : 0.42 + c.rng() * 0.06, 1.55);
  });

  // Glass-bell melody.
  for (const [beat, note, vel] of MENU_BELLS[k]) {
    bell(c, beat, note, vel ?? 0.5, note === 'D5' || note === 'A4' || note === 'G4' ? 3.4 : 3.0);
  }

  // Barely-there ritual drum: one soft deep beat at the top of each 4-bar phrase.
  if (k === 0) drum(c, 0, 'deep', 0.32, -0.1, 0.3);
  if (k === 4) drum(c, 0, 'deep', 0.24, -0.06, 0.3);
  if (k === 7) drum(c, 3.5, 'frame', 0.1, 0.14, 0.24);
}

/* ========================================================================== */
/* CAMPAIGN — "Choose Your Vigil" (72 BPM, 8 bars ≈ 26.7 s)                    */
/* ========================================================================== */

const CAMPAIGN_PAD: string[][] = [
  ['D2', 'A2', 'D3', 'F3', 'A3', 'E4'],
  ['Bb2', 'F3', 'Bb3', 'D4', 'A4'],
  ['F2', 'C3', 'F3', 'A3', 'G4'],
  ['C2', 'G2', 'C3', 'E3', 'G3', 'D4'],
  ['D2', 'A2', 'D3', 'F3', 'A3'],
  ['Bb2', 'F3', 'Bb3', 'D4', 'A4'],
  ['G2', 'D3', 'G3', 'Bb3', 'D4', 'A4'],
  ['A2', 'E3', 'A3', 'D4', 'G4'],
];
const CAMPAIGN_PAD_A7 = ['A2', 'E3', 'G3', 'C#4', 'E4'];

const CAMPAIGN_ARP: string[][] = [
  ['D3', 'A3', 'D4', 'F4', 'A4', 'F4', 'E4', 'D4'],
  ['Bb2', 'F3', 'Bb3', 'D4', 'F4', 'A4', 'F4', 'D4'],
  ['F3', 'C4', 'F4', 'A4', 'C5', 'A4', 'G4', 'A4'],
  ['C3', 'G3', 'C4', 'E4', 'G4', 'E4', 'D4', 'G4'],
  ['D3', 'A3', 'D4', 'F4', 'A4', 'E4', 'F4', 'D4'],
  ['Bb2', 'F3', 'Bb3', 'D4', 'F4', 'A4', 'F4', 'D4'],
  ['G3', 'D4', 'G4', 'Bb4', 'A4', 'G4', 'D4', 'Bb3'],
  ['A2', 'E3', 'A3', 'D4', 'G4', 'E4', 'D4', 'A3'],
];

const CAMPAIGN_BASS: Array<[string, string]> = [
  ['D2', 'A2'],
  ['Bb2', 'F2'],
  ['F2', 'C3'],
  ['C2', 'G2'],
  ['D2', 'A2'],
  ['Bb2', 'F2'],
  ['G2', 'D3'],
  ['A2', 'E3'],
];

const CAMPAIGN_BELLS: Array<Array<[number, string, number]>> = [
  [[1.0, 'D5', 0.46], [2.0, 'A5', 0.4]],
  [[0.5, 'F5', 0.42], [2.5, 'D5', 0.42]],
  [[1.0, 'C5', 0.4], [2.0, 'A5', 0.42], [3.0, 'G5', 0.36]],
  [[0.5, 'E5', 0.42], [2.0, 'G5', 0.38]],
  [[1.0, 'D5', 0.46], [2.0, 'A5', 0.42], [3.0, 'F5', 0.38]],
  [[0.5, 'D5', 0.42], [2.0, 'A5', 0.4]],
  [[1.0, 'Bb4', 0.42], [2.0, 'D5', 0.42], [3.0, 'A5', 0.4]],
  [[0.5, 'E5', 0.42], [2.0, 'A5', 0.42], [3.0, 'G5', 0.36]],
];

/** Distant horn call over the second half: [beat, note, beats, velocity]. */
const CAMPAIGN_CALL: Array<Array<[number, string, number, number]>> = [
  [[0, 'D4', 1.5, 0.56], [1.5, 'F4', 0.5, 0.48], [2.0, 'A4', 1.5, 0.58], [3.5, 'G4', 0.5, 0.48]],
  [[0, 'F4', 2.0, 0.56], [2.0, 'D4', 1.0, 0.5], [3.0, 'C4', 1.0, 0.48]],
  [[0, 'Bb3', 1.5, 0.54], [1.5, 'D4', 0.5, 0.48], [2.0, 'G4', 1.5, 0.58], [3.5, 'F4', 0.5, 0.48]],
  [[0, 'E4', 1.0, 0.56], [1.0, 'D4', 0.75, 0.5], [2.0, 'C#4', 1.0, 0.52], [3.0, 'A3', 1.0, 0.5]],
];

function scheduleCampaign(c: BarCtx): void {
  const k = loopBar(c.bar, 8);

  // Warm string bed (lighter and clearer than the menu's dark pad).
  if (k === 7) {
    playPad(c.bus, c.t, CAMPAIGN_PAD[7], 2 * c.beat, { kind: 'warm', level: 0.15, attack: 0.45, release: 1.4, cutoff: 820, rev: 0.4 });
    playPad(c.bus, at(c, 2), CAMPAIGN_PAD_A7, 2 * c.beat, { kind: 'warm', level: 0.15, attack: 0.4, release: 1.6, cutoff: 860, rev: 0.4 });
  } else {
    playPad(c.bus, c.t, CAMPAIGN_PAD[k], c.barDur, { kind: 'warm', level: 0.15, attack: 0.95, release: 1.7, cutoff: 820, rev: 0.4 });
  }

  // Gentle bass heartbeat: root on 1, fifth on 3.
  const [root, fifth] = CAMPAIGN_BASS[k];
  playBass(c.bus, at(c, 0), root, 1.45 * c.beat, { shape: 'pulse', velocity: 0.62, attack: 0.035, release: 0.42, cutoff: 360, rev: 0.06 });
  playBass(c.bus, at(c, 2), fifth, 1.45 * c.beat, { shape: 'pulse', velocity: 0.5, attack: 0.035, release: 0.42, cutoff: 360, rev: 0.06 });

  // Moving lyre arpeggio in eighth notes.
  CAMPAIGN_ARP[k].forEach((note, i) => {
    const accent = i === 0 || i === 4;
    pluck(c, i * 0.5, note, (accent ? 0.6 : 0.39) + c.rng() * 0.06, 0.92, i % 2 === 0 ? -0.28 : 0.28, 0.3);
  });

  // Icy bell sparkles.
  for (const [beat, note, vel] of CAMPAIGN_BELLS[k]) {
    bell(c, beat, note, vel, 2.9, panFor(beat, 0.22), 0.58);
  }

  // Choir swells on the D-minor bars plus the A7 turn.
  if (k === 0 || k === 4) {
    choir(c, 0, ['D4', 'F4', 'A4'], 7.2, 0.4, 'ooh', 1.8, 2.0, 0.66);
  }
  if (k === 7) {
    choir(c, 2, ['C#4', 'E4', 'A4'], 2.15, 0.34, 'ah', 0.7, 1.7, 0.66);
  }

  // Soft frame-drum pulse and a deep beat on the phrase starts.
  drum(c, 0, 'frame', 0.28, -0.12, 0.2);
  drum(c, 2, 'frame', 0.18, -0.08, 0.2);
  if (k % 2 === 0) drum(c, 2.5, 'frame', 0.11, 0.06, 0.2);
  drum(c, 1.5, 'rim', 0.06, 0.22, 0.18);
  drum(c, 3.5, 'rim', 0.075, 0.22, 0.18);
  if (k === 0 || k === 4) drum(c, 0, 'deep', 0.2, 0, 0.26);

  // Distant horn call over the second half.
  if (k >= 4) {
    for (const [beat, note, beats, vel] of CAMPAIGN_CALL[k - 4]) {
      horn(c, beat, note, beats, vel, { cutoff: 900, rev: 0.47, pan: 0.06 });
    }
  }
}

/* ========================================================================== */
/* BATTLE — "The Watch Holds" (100 BPM, 16 bars ≈ 38.4 s)                      */
/* ========================================================================== */

interface BattleBar {
  pad: string[];
  root: string;
  fifth: string;
  /** Eight eighth-note ostinato steps. */
  ost: string[];
}

const BATTLE_BARS: BattleBar[] = [
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', ost: ['D3', 'D3', 'F3', 'D3', 'A3', 'G3', 'F3', 'E3'] },
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', ost: ['D3', 'D3', 'F3', 'D3', 'A3', 'G3', 'F3', 'E3'] },
  { pad: ['Bb2', 'F3', 'Bb3', 'D4', 'F4'], root: 'Bb1', fifth: 'F2', ost: ['Bb2', 'Bb2', 'D3', 'Bb2', 'F3', 'E3', 'D3', 'C3'] },
  { pad: ['C2', 'G2', 'C3', 'E3', 'G3'], root: 'C2', fifth: 'G2', ost: ['C3', 'C3', 'E3', 'C3', 'G3', 'F3', 'E3', 'D3'] },
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', ost: ['D3', 'D3', 'F3', 'D3', 'A3', 'G3', 'F3', 'E3'] },
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', ost: ['D3', 'D3', 'F3', 'D3', 'A3', 'G3', 'F3', 'E3'] },
  { pad: ['G2', 'D3', 'G3', 'Bb3', 'D4'], root: 'G2', fifth: 'D3', ost: ['G2', 'G2', 'Bb2', 'G2', 'D3', 'C3', 'Bb2', 'A2'] },
  { pad: ['A2', 'E3', 'A3', 'D4', 'G4'], root: 'A2', fifth: 'E3', ost: ['A2', 'A2', 'D3', 'A2', 'E3', 'G3', 'E3', 'C#3'] },
  { pad: ['Bb2', 'F3', 'Bb3', 'D4', 'F4'], root: 'Bb1', fifth: 'F2', ost: ['Bb2', 'Bb2', 'D3', 'Bb2', 'F3', 'E3', 'D3', 'C3'] },
  { pad: ['C2', 'G2', 'C3', 'E3', 'G3'], root: 'C2', fifth: 'G2', ost: ['C3', 'C3', 'E3', 'C3', 'G3', 'F3', 'E3', 'D3'] },
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', ost: ['D3', 'D3', 'F3', 'D3', 'A3', 'G3', 'F3', 'E3'] },
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', ost: ['D3', 'D3', 'F3', 'D3', 'A3', 'G3', 'F3', 'E3'] },
  { pad: ['G2', 'D3', 'G3', 'Bb3', 'D4'], root: 'G2', fifth: 'D3', ost: ['G2', 'G2', 'Bb2', 'G2', 'D3', 'C3', 'Bb2', 'A2'] },
  { pad: ['Bb2', 'F3', 'Bb3', 'D4', 'F4'], root: 'Bb1', fifth: 'F2', ost: ['Bb2', 'Bb2', 'D3', 'Bb2', 'F3', 'E3', 'D3', 'C3'] },
  { pad: ['A2', 'E3', 'A3', 'D4', 'G4'], root: 'A2', fifth: 'E3', ost: ['A2', 'A2', 'D3', 'A2', 'E3', 'G3', 'E3', 'D3'] },
  { pad: ['A2', 'E3', 'G3', 'C#4'], root: 'A2', fifth: 'E3', ost: ['A2', 'A2', 'C#3', 'A2', 'E3', 'G3', 'E3', 'C#3'] },
];
const BATTLE_PAD_A7 = ['A2', 'E3', 'G3', 'C#4', 'E4'];
const BATTLE_BASS_PULSE: Array<[number, number]> = [
  [0, 0.95],
  [0.75, 0.5],
  [1.5, 0.68],
  [2.0, 0.9],
  [2.75, 0.5],
  [3.5, 0.66],
];

const BATTLE_BELLS: Record<number, Array<[number, string, number]>> = {
  0: [[0, 'D5', 0.36], [2.0, 'A5', 0.3]],
  2: [[1.0, 'F5', 0.32], [3.0, 'D5', 0.3]],
  4: [[0, 'A5', 0.32], [2.0, 'F5', 0.3]],
  6: [[1.0, 'G5', 0.3], [3.0, 'D5', 0.3]],
  8: [[0, 'Bb5', 0.32], [2.0, 'F5', 0.3]],
  10: [[0, 'A5', 0.32], [2.5, 'D5', 0.3]],
  12: [[0, 'G5', 0.3], [2.0, 'Bb5', 0.3]],
  14: [[0, 'E5', 0.3], [2.0, 'A5', 0.32]],
};

/** Restrained horn theme, second half only: [beat, note, beats, velocity]. */
const BATTLE_HORN: Array<Array<[number, string, number, number]>> = [
  [[0, 'F4', 1.5, 0.6], [1.5, 'E4', 0.5, 0.5], [2.0, 'D4', 1.5, 0.58], [3.5, 'F4', 0.5, 0.5]],
  [[0, 'G4', 2.0, 0.62], [2.0, 'E4', 1.0, 0.54], [3.0, 'D4', 1.0, 0.52]],
  [[0, 'A4', 1.5, 0.62], [1.5, 'G4', 0.5, 0.52], [2.0, 'F4', 1.5, 0.58], [3.5, 'E4', 0.5, 0.5]],
  [[0, 'D4', 2.5, 0.6]],
  [[0, 'G4', 1.5, 0.62], [1.5, 'Bb4', 0.5, 0.52], [2.0, 'A4', 1.0, 0.56], [3.0, 'G4', 1.0, 0.54]],
  [[0, 'F4', 2.0, 0.6], [2.0, 'D4', 1.0, 0.52], [3.0, 'F4', 1.0, 0.54]],
  [[0, 'E4', 2.0, 0.58], [2.0, 'D4', 1.0, 0.5], [3.0, 'E4', 0.75, 0.54]],
  [[0, 'C#4', 1.0, 0.56], [1.0, 'E4', 1.0, 0.56], [2.0, 'A4', 2.0, 0.62]],
];

/** Quiet choir entries on the first beat of the given bar. */
const BATTLE_CHOIR: Record<number, { notes: string[]; beats: number; vel: number }> = {
  0: { notes: ['D4', 'F4', 'A4'], beats: 6.0, vel: 0.32 },
  4: { notes: ['D4', 'F4', 'A4'], beats: 6.0, vel: 0.34 },
  8: { notes: ['Bb3', 'D4', 'F4'], beats: 6.0, vel: 0.34 },
  10: { notes: ['D4', 'F4', 'A4'], beats: 6.0, vel: 0.36 },
  12: { notes: ['G3', 'Bb3', 'D4'], beats: 6.0, vel: 0.35 },
  14: { notes: ['E4', 'A4'], beats: 6.0, vel: 0.34 },
};

function scheduleBattle(c: BarCtx): void {
  const k = loopBar(c.bar, 16);
  const b = BATTLE_BARS[k];
  const secondHalf = k >= 8;

  // Dark pad; bar 7 splits A7sus4 -> A7 into the second half.
  if (k === 7) {
    playPad(c.bus, c.t, b.pad, 2 * c.beat, { kind: 'dark', level: 0.135, attack: 0.45, release: 1.0, cutoff: 640, rev: 0.36 });
    playPad(c.bus, at(c, 2), BATTLE_PAD_A7, 2 * c.beat, { kind: 'dark', level: 0.135, attack: 0.4, release: 1.1, cutoff: 680, rev: 0.36 });
  } else {
    playPad(c.bus, c.t, b.pad, c.barDur, { kind: 'dark', level: 0.135, attack: 0.6, release: 1.1, cutoff: secondHalf ? 690 : 640, rev: 0.36 });
  }

  // Low pulse: root-root-root-fifth-fifth-root in a syncopated eighth pattern.
  for (let i = 0; i < BATTLE_BASS_PULSE.length; i++) {
    const [beat, vel] = BATTLE_BASS_PULSE[i];
    const note = i === 3 || i === 4 ? b.fifth : b.root;
    playBass(c.bus, at(c, beat), note, 0.32 * c.beat, {
      shape: 'pulse', velocity: 0.62 * vel, attack: 0.014, release: 0.1, cutoff: 470, rev: 0.05,
    });
  }

  // Restrained cello ostinato in eighth notes.
  b.ost.forEach((note, i) => {
    const accent = i === 0 ? 0.62 : i === 4 ? 0.52 : 0.35 + c.rng() * 0.06;
    spiccato(c, i * 0.5, note, accent, 0.2 * c.beat, i % 2 === 0 ? -0.24 : 0.24, 0.26);
  });

  // Sparse icy bells.
  for (const [beat, note, vel] of BATTLE_BELLS[k] ?? []) {
    bell(c, beat, note, vel, 2.3, panFor(beat, 0.26), 0.56);
  }

  // Quiet choir.
  const ch = BATTLE_CHOIR[k];
  if (ch) choir(c, 0, ch.notes, ch.beats, ch.vel, 'ooh', 1.3, 1.8, 0.66);
  if (k === 15) choir(c, 2, ['C#4', 'E4', 'A4'], 2.2, 0.34, 'ah', 0.7, 1.7, 0.66);

  // Horn theme (second half).
  if (secondHalf) {
    for (const [beat, note, beats, vel] of BATTLE_HORN[k - 8]) {
      horn(c, beat, note, beats, vel, { cutoff: 1050, rev: 0.43, pan: 0.04 });
    }
  }

  // Frame / war drums: sparse kick, syncopated frame, quiet rim; fill every 4th bar.
  drum(c, 0, 'kick', secondHalf ? 0.6 : 0.55, 0, 0.12);
  drum(c, 2, 'kick', 0.4, 0, 0.12);
  drum(c, 1, 'frame', 0.3, -0.15, 0.15);
  drum(c, 2.5, 'frame', 0.2, 0.12, 0.15);
  drum(c, 3.5, 'frame', 0.26, -0.1, 0.15);
  drum(c, 1.5, 'rim', 0.1, 0.24, 0.15);
  drum(c, 3, 'rim', 0.1, 0.24, 0.15);
  if (secondHalf) {
    drum(c, 0.75, 'tom', 0.16, 0.16, 0.15);
    drum(c, 3.25, 'frame', 0.17, 0.1, 0.15);
  }
  if (k % 4 === 3) {
    drum(c, 3.25, 'tom', 0.2, 0.18, 0.16);
    drum(c, 3.5, 'tom', 0.26, 0.14, 0.16);
    drum(c, 3.75, 'frame', 0.24, 0.1, 0.16);
  }
  if (k === 0 || k === 8) drum(c, 0, 'crash', k === 0 ? 0.32 : 0.24, -0.1, 0.28);

  // Quiet riser into the next phrase / loop.
  if (k === 7 || k === 15) {
    playNoise(c.bus, at(c, 2), { duration: 2 * c.beat + 0.1, attack: 2 * c.beat, freq: 280, freqEnd: 1500, q: 1.1, peak: 0.028, rev: 0.35 });
  }
}

/* ========================================================================== */
/* BOSS — "The Hollow Crown" (126 BPM, 16 bars ≈ 30.5 s)                       */
/* ========================================================================== */

interface BossBar {
  pad: string[];
  root: string;
  fifth: string;
  /** Low brass voicing (dark; tritones / minor seconds for menace). */
  brass: string[];
  /** Sixteen 16th-note ostinato steps. */
  ost: string[];
}

const BOSS_BARS: BossBar[] = [
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', brass: ['D2', 'A2', 'D3', 'Ab3'], ost: ['D3', 'D3', 'D3', 'D3', 'F3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'A3', 'G3', 'Eb3', 'D3'] },
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', brass: ['D2', 'A2', 'D3', 'Ab3'], ost: ['D3', 'D3', 'D3', 'D3', 'F3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'A3', 'G3', 'Eb3', 'D3'] },
  { pad: ['Eb2', 'Bb2', 'Eb3', 'G3', 'D4'], root: 'Eb2', fifth: 'Bb2', brass: ['Eb2', 'Bb2', 'Eb3', 'G3'], ost: ['Eb3', 'Eb3', 'Eb3', 'Eb3', 'G3', 'Eb3', 'Eb3', 'Eb3', 'Eb3', 'Eb3', 'Eb3', 'Eb3', 'Bb3', 'G3', 'F3', 'Eb3'] },
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', brass: ['D2', 'A2', 'D3', 'Ab3'], ost: ['D3', 'D3', 'D3', 'D3', 'F3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'A3', 'G3', 'Eb3', 'D3'] },
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', brass: ['D2', 'A2', 'D3', 'Ab3'], ost: ['D3', 'D3', 'D3', 'D3', 'F3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'A3', 'G3', 'Eb3', 'D3'] },
  { pad: ['Bb2', 'F3', 'Bb3', 'D4', 'A4'], root: 'Bb1', fifth: 'F2', brass: ['Bb1', 'F2', 'Bb2', 'D3'], ost: ['Bb2', 'Bb2', 'Bb2', 'Bb2', 'D3', 'Bb2', 'Bb2', 'Bb2', 'Bb2', 'Bb2', 'Bb2', 'Bb2', 'F3', 'Eb3', 'D3', 'C3'] },
  { pad: ['Eb2', 'Bb2', 'Eb3', 'G3', 'D4'], root: 'Eb2', fifth: 'Bb2', brass: ['Eb2', 'Bb2', 'Eb3', 'G3'], ost: ['Eb3', 'Eb3', 'Eb3', 'Eb3', 'G3', 'Eb3', 'Eb3', 'Eb3', 'Eb3', 'Eb3', 'Eb3', 'Eb3', 'Bb3', 'G3', 'F3', 'Eb3'] },
  { pad: ['A2', 'E3', 'A3', 'D4', 'G4'], root: 'A2', fifth: 'E3', brass: ['A1', 'E2', 'A2', 'D3'], ost: ['A2', 'A2', 'A2', 'A2', 'D3', 'A2', 'A2', 'A2', 'A2', 'A2', 'A2', 'A2', 'G3', 'E3', 'D3', 'C#3'] },
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', brass: ['D2', 'A2', 'D3', 'Ab3'], ost: ['D3', 'D3', 'D3', 'D3', 'F3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'A3', 'G3', 'Eb3', 'D3'] },
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', brass: ['D2', 'A2', 'D3', 'Ab3'], ost: ['D3', 'D3', 'D3', 'D3', 'F3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'A3', 'G3', 'Eb3', 'D3'] },
  { pad: ['Eb2', 'Bb2', 'Eb3', 'G3', 'D4'], root: 'Eb2', fifth: 'Bb2', brass: ['Eb2', 'Bb2', 'Eb3', 'G3'], ost: ['Eb3', 'Eb3', 'Eb3', 'Eb3', 'G3', 'Eb3', 'Eb3', 'Eb3', 'Eb3', 'Eb3', 'Eb3', 'Eb3', 'Bb3', 'G3', 'F3', 'Eb3'] },
  { pad: ['D2', 'A2', 'D3', 'F3', 'A3'], root: 'D2', fifth: 'A2', brass: ['D2', 'A2', 'D3', 'Ab3'], ost: ['D3', 'D3', 'D3', 'D3', 'F3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'D3', 'A3', 'G3', 'Eb3', 'D3'] },
  { pad: ['Bb2', 'F3', 'Bb3', 'D4', 'A4'], root: 'Bb1', fifth: 'F2', brass: ['Bb1', 'F2', 'Bb2', 'D3'], ost: ['Bb2', 'Bb2', 'Bb2', 'Bb2', 'D3', 'Bb2', 'Bb2', 'Bb2', 'Bb2', 'Bb2', 'Bb2', 'Bb2', 'F3', 'Eb3', 'D3', 'C3'] },
  { pad: ['Ab2', 'Eb3', 'Ab3', 'C4', 'G4'], root: 'Ab1', fifth: 'Eb2', brass: ['Ab1', 'Eb2', 'Ab2', 'C3'], ost: ['Ab2', 'Ab2', 'Ab2', 'Ab2', 'C3', 'Ab2', 'Ab2', 'Ab2', 'Ab2', 'Ab2', 'Ab2', 'Ab2', 'Eb3', 'C3', 'Bb2', 'Ab2'] },
  { pad: ['A2', 'E3', 'A3', 'D4', 'G4'], root: 'A2', fifth: 'E3', brass: ['A1', 'E2', 'A2', 'D3'], ost: ['A2', 'A2', 'A2', 'A2', 'D3', 'A2', 'A2', 'A2', 'A2', 'A2', 'A2', 'A2', 'G3', 'E3', 'D3', 'A2'] },
  { pad: ['A2', 'E3', 'G3', 'C#4', 'E4'], root: 'A2', fifth: 'E3', brass: ['A1', 'E2', 'A2', 'C#3'], ost: ['A2', 'A2', 'A2', 'A2', 'C#3', 'A2', 'A2', 'A2', 'A2', 'A2', 'A2', 'A2', 'G3', 'E3', 'C#3', 'A2'] },
];
const BOSS_PAD_A7SUS = ['A2', 'E3', 'A3', 'D4', 'G4'];
const BOSS_PAD_A7 = ['A2', 'E3', 'G3', 'C#4', 'E4'];
const BOSS_BRASS_A7SUS = ['A1', 'E2', 'A2', 'D3'];
const BOSS_BRASS_A7 = ['A1', 'E2', 'A2', 'C#3'];

const BOSS_BASS_PULSE: Array<[number, number]> = [
  [0, 0.95],
  [0.5, 0.42],
  [1.0, 0.6],
  [1.5, 0.42],
  [2.0, 0.86],
  [2.5, 0.42],
  [3.0, 0.6],
  [3.5, 0.52],
];

/** Heavy boss horn motif: bars 4–7 and 12–15: [beat, note, beats, velocity]. */
const BOSS_HORN: Record<number, Array<[number, string, number, number]>> = {
  4: [[0, 'D3', 1.5, 0.66], [1.5, 'F3', 0.5, 0.56], [2.0, 'Eb3', 1.0, 0.62], [3.0, 'D3', 1.0, 0.6]],
  5: [[0, 'F3', 2.0, 0.66], [2.0, 'Eb3', 1.0, 0.56], [3.0, 'D3', 1.0, 0.58]],
  6: [[0, 'Eb3', 2.0, 0.66], [2.0, 'G3', 1.0, 0.62], [3.0, 'F3', 1.0, 0.58]],
  7: [[0, 'E3', 1.5, 0.64], [1.5, 'D3', 0.5, 0.56], [2.0, 'C#3', 2.0, 0.62]],
  12: [[0, 'F3', 1.5, 0.66], [1.5, 'G3', 0.5, 0.56], [2.0, 'A3', 1.5, 0.66], [3.5, 'G3', 0.5, 0.56]],
  13: [[0, 'Ab3', 1.5, 0.68], [1.5, 'G3', 0.5, 0.56], [2.0, 'Eb3', 2.0, 0.64]],
  14: [[0, 'E3', 2.0, 0.64], [2.0, 'D3', 1.0, 0.56], [3.0, 'E3', 1.0, 0.6]],
  15: [[0, 'E3', 1.5, 0.64], [1.5, 'C#3', 0.5, 0.56], [2.0, 'A2', 2.0, 0.64]],
};

/** Dissonant choir voicings: [bar, notes, beats, vowel, velocity]. */
const BOSS_CHOIR: Array<[number, string[], number, ChoirVowel, number]> = [
  [0, ['D4', 'Eb4', 'A4'], 8.0, 'oh', 0.36],
  [2, ['Eb4', 'G4', 'A4'], 8.0, 'oh', 0.34],
  [4, ['D4', 'Eb4', 'A4'], 8.0, 'oh', 0.36],
  [6, ['Eb4', 'G4', 'A4'], 8.0, 'ah', 0.36],
  [8, ['D4', 'Eb4', 'A4'], 8.0, 'oh', 0.38],
  [10, ['Eb4', 'G4', 'A4'], 8.0, 'ah', 0.38],
  [12, ['Bb3', 'D4', 'F4'], 4.0, 'ah', 0.38],
  [13, ['C4', 'Eb4', 'G4'], 4.0, 'ah', 0.38],
  [14, ['E4', 'A4', 'D5'], 4.0, 'ah', 0.4],
];
const BOSS_CHOIR_15: [string[], number, number] = [['C#4', 'E4', 'A4'], 4.0, 0.4];

function scheduleBoss(c: BarCtx): void {
  const k = loopBar(c.bar, 16);
  const b = BOSS_BARS[k];
  const isFill = k === 7 || k === 15;

  // Pad: darker and more chromatic than battle; hurts most on bar 14's sus4.
  if (k === 7 || k === 14) {
    playPad(c.bus, c.t, BOSS_PAD_A7SUS, 2 * c.beat, { kind: 'dark', level: 0.125, attack: 0.4, release: 0.9, cutoff: 600, rev: 0.36 });
    playPad(c.bus, at(c, 2), BOSS_PAD_A7, 2 * c.beat, { kind: 'dark', level: 0.125, attack: 0.35, release: 1.0, cutoff: 660, rev: 0.36 });
  } else {
    playPad(c.bus, c.t, b.pad, c.barDur, { kind: 'dark', level: 0.125, attack: 0.5, release: 0.9, cutoff: 620, rev: 0.36 });
  }

  // Low brass swells: every bar; the A7sus4/A7 bars split the swell.
  if (k === 7 || k === 14) {
    playBrassSwell(c.bus, c.t, BOSS_BRASS_A7SUS, 2 * c.beat, { velocity: 0.58, attack: 0.28, release: 0.55, cutoff: 540, rev: 0.3 });
    playBrassSwell(c.bus, at(c, 2), BOSS_BRASS_A7, 2 * c.beat, { velocity: 0.6, attack: 0.26, release: 0.6, cutoff: 600, rev: 0.3 });
  } else {
    playBrassSwell(c.bus, c.t, b.brass, c.barDur, { velocity: 0.58, attack: 0.3, release: 0.72, cutoff: k === 0 || k === 8 ? 620 : 540, rev: 0.3 });
  }

  // Fast 16th-note ostinato with accents every quarter; heavier in the second half.
  b.ost.forEach((note, i) => {
    const accent = i % 4 === 0 ? 0.56 + (k >= 8 ? 0.06 : 0) : 0.33 + c.rng() * 0.06;
    spiccato(c, i * 0.25, note, accent, 0.085, i % 2 === 0 ? -0.26 : 0.26, 0.22);
  });

  // Driving eighth-note bass pedal.
  for (let i = 0; i < BOSS_BASS_PULSE.length; i++) {
    const [beat, vel] = BOSS_BASS_PULSE[i];
    const note = i === 6 ? b.fifth : b.root;
    playBass(c.bus, at(c, beat), note, 0.2 * c.beat, {
      shape: 'pulse', velocity: 0.68 * vel, attack: 0.012, release: 0.08, cutoff: 520, rev: 0.04,
    });
  }

  // Dissonant choir.
  for (const [bar, notes, beats, vowel, vel] of BOSS_CHOIR) {
    if (bar === k) choir(c, 0, notes, beats, vel, vowel, 1.2, 1.5, 0.62);
  }
  if (k === 15) choir(c, 0, BOSS_CHOIR_15[0], BOSS_CHOIR_15[1], BOSS_CHOIR_15[2], 'ah', 0.9, 1.6, 0.62);

  // Heavy war-drum pattern.
  drum(c, 0, 'kick', 0.86, 0, 0.12);
  drum(c, 1.5, 'kick', 0.5, 0, 0.12);
  drum(c, 2, 'kick', 0.82, 0, 0.12);
  drum(c, 3, 'kick', 0.45, 0, 0.12);
  drum(c, 3.5, 'kick', 0.5, 0, 0.12);
  drum(c, 0.75, 'tom', 0.44, 0.16, 0.15);
  drum(c, 1, 'tom', 0.3, 0.12, 0.15);
  drum(c, 2.5, 'tom', 0.5, 0.16, 0.15);
  drum(c, 2.75, 'tom', 0.36, 0.1, 0.15);
  drum(c, 3.75, 'tom', 0.44, 0.14, 0.15);
  drum(c, 0.5, 'rim', 0.16, -0.24, 0.15);
  drum(c, 1.75, 'rim', 0.18, 0.24, 0.15);
  drum(c, 2.25, 'rim', 0.16, -0.2, 0.15);
  drum(c, 3.25, 'rim', 0.2, 0.24, 0.15);
  if (isFill) {
    drum(c, 3, 'tom', 0.42, 0.12, 0.16);
    drum(c, 3.25, 'tom', 0.48, 0.16, 0.16);
    drum(c, 3.5, 'tom', 0.54, 0.12, 0.16);
    drum(c, 3.75, 'tom', 0.62, 0.16, 0.16);
    drum(c, 3.5, 'frame', 0.3, -0.12, 0.16);
  }
  if (k === 0 || k === 8) {
    drum(c, 0, 'deep', 0.7, 0, 0.2);
    drum(c, 0, 'crash', k === 0 ? 0.5 : 0.42, -0.12, 0.3);
  }
  if (k === 12) drum(c, 0, 'crash', 0.32, 0.14, 0.3);

  // Menacing horn motif.
  const phrase = BOSS_HORN[k];
  if (phrase) {
    for (const [beat, note, beats, vel] of phrase) {
      horn(c, beat, note, beats, vel, { cutoff: 820, rev: 0.36, pan: 0.02, vibrato: 4 });
    }
  }

  // Sparse icy bells (tritone pings at the top of each 8-bar section).
  if (k === 0 || k === 8) {
    bell(c, 0, k === 0 ? 'D5' : 'A5', 0.38, 2.8, -0.22, 0.6);
    bell(c, 0.5, k === 0 ? 'Ab5' : 'D5', 0.26, 2.8, 0.24, 0.6);
  }
  if (k === 4) bell(c, 1.5, 'Eb5', 0.28, 2.6, 0.2, 0.6);
  if (k === 12) {
    bell(c, 0, 'Bb5', 0.32, 2.6, -0.2, 0.6);
    bell(c, 1.5, 'E5', 0.26, 2.4, 0.22, 0.6);
  }

  // Riser into the phrase turnaround and the loop.
  if (isFill) {
    playNoise(c.bus, at(c, 2.5), { duration: 1.5 * c.beat + 0.08, attack: 1.5 * c.beat, freq: 300, freqEnd: 1900, q: 1.2, peak: 0.045, rev: 0.36 });
  } else if (k % 4 === 3) {
    playNoise(c.bus, at(c, 3), { duration: 0.9 * c.beat, attack: 0.9 * c.beat, freq: 320, freqEnd: 1400, q: 1.2, peak: 0.028, rev: 0.32 });
  }
}

/* ========================================================================== */
/* VICTORY — "Dawn Over the Bastion" (76 BPM, 8 bars ≈ 25.3 s)                 */
/* ========================================================================== */

const VICTORY_PAD: string[][] = [
  ['D2', 'A2', 'D3', 'F#3', 'A3', 'E4'],
  ['G2', 'D3', 'G3', 'B3', 'D4', 'A4'],
  ['B2', 'F#3', 'B3', 'D4', 'F#4'],
  ['A2', 'E3', 'A3', 'C#4', 'E4'],
  ['D2', 'A2', 'D3', 'F#3', 'A3', 'E4'],
  ['G2', 'D3', 'G3', 'B3', 'D4'],
  ['E2', 'B2', 'E3', 'G3', 'D4'],
  ['A2', 'E3', 'A3', 'D4', 'E4'],
];
const VICTORY_PAD_A = ['A2', 'E3', 'A3', 'C#4', 'E4'];

const VICTORY_HARP: string[][] = [
  ['D3', 'A3', 'D4', 'F#4', 'A4', 'F#4', 'D4', 'A3'],
  ['G2', 'D3', 'G3', 'B3', 'D4', 'B3', 'G3', 'D4'],
  ['B2', 'F#3', 'B3', 'D4', 'F#4', 'D4', 'B3', 'F#3'],
  ['A2', 'E3', 'A3', 'C#4', 'E4', 'C#4', 'A3', 'E3'],
  ['D3', 'A3', 'D4', 'F#4', 'A4', 'D5', 'A4', 'F#4'],
  ['G3', 'D4', 'G4', 'B4', 'D5', 'B4', 'G4', 'D4'],
  ['E3', 'B3', 'E4', 'G4', 'B4', 'G4', 'E4', 'B3'],
  ['A2', 'E3', 'A3', 'D4', 'E4', 'C#4', 'A3', 'E3'],
];

const VICTORY_BASS: Array<[string, string]> = [
  ['D2', 'A2'],
  ['G2', 'D3'],
  ['B1', 'F#2'],
  ['A2', 'E3'],
  ['D2', 'A2'],
  ['G2', 'D3'],
  ['E2', 'B2'],
  ['A2', 'E3'],
];

/** Warm resolving horn melody: F# A D A | B A G D | F# E D F# | E C# E | ... */
const VICTORY_HORN: Array<Array<[number, string, number, number]>> = [
  [[0, 'F#4', 1.0, 0.62], [1.0, 'A4', 1.0, 0.58], [2.0, 'D5', 1.5, 0.66], [3.5, 'A4', 0.5, 0.54]],
  [[0, 'B4', 1.5, 0.62], [1.5, 'A4', 0.5, 0.54], [2.0, 'G4', 1.0, 0.58], [3.0, 'D4', 1.0, 0.54]],
  [[0, 'F#4', 1.5, 0.62], [1.5, 'E4', 0.5, 0.54], [2.0, 'D4', 1.5, 0.58], [3.5, 'F#4', 0.5, 0.54]],
  [[0, 'E4', 2.0, 0.6], [2.0, 'C#4', 1.0, 0.54], [3.0, 'E4', 1.0, 0.56]],
  [[0, 'F#4', 1.0, 0.62], [1.0, 'A4', 0.5, 0.56], [1.5, 'D5', 1.0, 0.68], [2.5, 'E5', 1.0, 0.64], [3.5, 'D5', 0.5, 0.58]],
  [[0, 'B4', 1.5, 0.64], [1.5, 'A4', 0.5, 0.56], [2.0, 'G4', 1.0, 0.6], [3.0, 'B4', 1.0, 0.58]],
  [[0, 'D5', 1.5, 0.64], [1.5, 'B4', 0.5, 0.56], [2.0, 'G4', 1.0, 0.58], [3.0, 'E4', 1.0, 0.56]],
  [[0, 'E4', 1.0, 0.58], [1.0, 'D4', 1.0, 0.54], [2.0, 'C#4', 1.0, 0.56], [3.0, 'E4', 1.0, 0.58]],
];

const VICTORY_BELLS: Array<Array<[number, string, number]>> = [
  [[0, 'A5', 0.36], [2.0, 'F#5', 0.32]],
  [[0.5, 'B5', 0.3], [2.5, 'D5', 0.32]],
  [[0, 'F#5', 0.32], [2.0, 'D5', 0.3]],
  [[0.5, 'E5', 0.32], [2.0, 'A5', 0.34]],
  [[0, 'A5', 0.36], [1.5, 'F#5', 0.3], [2.5, 'A5', 0.32]],
  [[0.5, 'G5', 0.32], [2.0, 'B5', 0.3]],
  [[0.5, 'B4', 0.3], [2.0, 'E5', 0.32]],
  [[0.5, 'E5', 0.32], [2.0, 'A5', 0.36]],
];

function scheduleVictory(c: BarCtx): void {
  const k = loopBar(c.bar, 8);

  // Warm pad, D major, with the A7sus4 -> A turn in the last bar.
  if (k === 7) {
    playPad(c.bus, c.t, VICTORY_PAD[7], 2 * c.beat, { kind: 'warm', level: 0.155, attack: 0.4, release: 1.3, cutoff: 1000, rev: 0.42 });
    playPad(c.bus, at(c, 2), VICTORY_PAD_A, 2 * c.beat, { kind: 'warm', level: 0.155, attack: 0.35, release: 1.6, cutoff: 1050, rev: 0.42 });
  } else {
    playPad(c.bus, c.t, VICTORY_PAD[k], c.barDur, { kind: 'warm', level: 0.155, attack: 0.8, release: 1.8, cutoff: 1000, rev: 0.42 });
  }

  // Warm legato bass.
  const [root, fifth] = VICTORY_BASS[k];
  playBass(c.bus, at(c, 0), root, 1.6 * c.beat, { shape: 'sustain', velocity: 0.62, attack: 0.07, release: 0.42, cutoff: 340, rev: 0.08 });
  playBass(c.bus, at(c, 2), fifth, 1.5 * c.beat, { shape: 'sustain', velocity: 0.48, attack: 0.07, release: 0.42, cutoff: 340, rev: 0.08 });

  // Harp arpeggio in eighths.
  VICTORY_HARP[k].forEach((note, i) => {
    const accent = i === 0 || i === 4;
    pluck(c, i * 0.5, note, (accent ? 0.56 : 0.38) + c.rng() * 0.06, 1.15, i % 2 === 0 ? -0.3 : 0.3, 0.36);
  });

  // Horn theme.
  for (const [beat, note, beats, vel] of VICTORY_HORN[k]) {
    horn(c, beat, note, beats, vel, { cutoff: 1250, rev: 0.44, pan: 0.05 });
  }

  // Bells.
  for (const [beat, note, vel] of VICTORY_BELLS[k]) {
    bell(c, beat, note, vel, 2.8, panFor(beat, 0.25), 0.6);
  }

  // Warm choir from the second half.
  if (k === 4) choir(c, 0, ['D4', 'F#4', 'A4'], 7.6, 0.42, 'ah', 1.6, 2.0, 0.66);
  if (k === 6) choir(c, 0, ['E4', 'G4', 'B4'], 3.8, 0.38, 'ah', 1.2, 1.8, 0.66);
  if (k === 7) choir(c, 0, ['E4', 'A4', 'C#5'], 3.8, 0.38, 'ah', 1.0, 1.8, 0.66);

  // Tender timpani / frame punctuation.
  if (k === 0 || k === 4) drum(c, 0, 'deep', 0.3, 0, 0.28);
  if (k >= 4 && k <= 6) {
    drum(c, 0, 'kick', 0.22, 0, 0.12);
    drum(c, 2, 'kick', 0.14, 0, 0.12);
  }
  if (k === 7) {
    drum(c, 3.0, 'frame', 0.14, 0.1, 0.18);
    drum(c, 3.25, 'frame', 0.16, 0.08, 0.18);
    drum(c, 3.5, 'frame', 0.2, 0.06, 0.18);
    drum(c, 3.75, 'frame', 0.24, 0.04, 0.18);
  }
}

/* ========================================================================== */
/* DEFEAT — "The Light Fails" (52 BPM, 8 bars ≈ 36.9 s)                        */
/* ========================================================================== */

const DEFEAT_PAD: string[][] = [
  ['D2', 'A2', 'D3', 'F3', 'A3'],
  ['C2', 'G2', 'C3', 'E3', 'G3', 'D4'],
  ['Bb2', 'F3', 'Bb3', 'D4', 'A4'],
  ['A2', 'E3', 'A3', 'D4', 'E4'],
  ['G2', 'D3', 'G3', 'Bb3', 'D4'],
  ['F2', 'C3', 'F3', 'A3', 'D4'],
  ['E2', 'B2', 'E3', 'G3', 'Bb3', 'D4'],
  ['A2', 'E3', 'A3', 'D4', 'E4'],
];
const DEFEAT_PAD_A7 = ['A2', 'E3', 'G3', 'C#4', 'E4'];
const DEFEAT_ROOTS = ['D2', 'C2', 'Bb1', 'A1', 'G2', 'F2', 'E2', 'A2'];

/** Descending string lament: A G F | E D C | D C Bb | A G E | ... */
const DEFEAT_LAMENT: Array<Array<[number, string, number, number]>> = [
  [[0, 'A4', 2.0, 0.64], [2.0, 'G4', 1.0, 0.56], [3.0, 'F4', 1.0, 0.58]],
  [[0, 'E4', 2.0, 0.62], [2.0, 'D4', 1.0, 0.54], [3.0, 'C4', 1.0, 0.56]],
  [[0, 'D4', 2.0, 0.6], [2.0, 'C4', 1.0, 0.54], [3.0, 'Bb3', 1.0, 0.56]],
  [[0, 'A3', 2.0, 0.58], [2.0, 'G3', 1.0, 0.52], [3.0, 'E3', 1.0, 0.52]],
  [[0, 'D4', 1.5, 0.6], [1.5, 'C4', 0.5, 0.52], [2.0, 'Bb3', 1.0, 0.56], [3.0, 'A3', 1.0, 0.54]],
  [[0, 'A3', 1.5, 0.58], [1.5, 'G3', 0.5, 0.5], [2.0, 'F3', 2.0, 0.54]],
  [[0, 'G3', 1.5, 0.56], [1.5, 'F3', 0.5, 0.5], [2.0, 'E3', 2.0, 0.52]],
  [[0, 'E3', 1.5, 0.56], [1.5, 'D3', 0.5, 0.5], [2.0, 'C#3', 1.0, 0.52], [3.0, 'A3', 1.0, 0.52]],
];

const DEFEAT_PLUCKS: Record<number, Array<[number, string, number]>> = {
  0: [[2.0, 'D3', 0.42], [3.0, 'A3', 0.36]],
  1: [[1.0, 'C4', 0.34], [3.0, 'G3', 0.36]],
  4: [[2.0, 'G3', 0.38], [3.0, 'D4', 0.34]],
  5: [[1.0, 'F3', 0.34], [2.5, 'A3', 0.36]],
};

function scheduleDefeat(c: BarCtx): void {
  const k = loopBar(c.bar, 8);

  // Cold drone for the whole loop + a dark pad per chord.
  if (k === 0) {
    playPad(c.bus, c.t, ['D2', 'A2'], c.barDur * 8 - 0.3, {
      kind: 'dark', level: 0.13, attack: 2.4, release: 2.6, cutoff: 280, rev: 0.32, movement: 0.16,
    });
  }
  if (k === 3 || k === 7) {
    playPad(c.bus, c.t, DEFEAT_PAD[k], 2 * c.beat, { kind: 'dark', level: 0.185, attack: 0.9, release: 1.9, cutoff: 560, rev: 0.42 });
    playPad(c.bus, at(c, 2), DEFEAT_PAD_A7, 2 * c.beat, { kind: 'dark', level: 0.185, attack: 0.8, release: 2.1, cutoff: 600, rev: 0.42 });
  } else {
    playPad(c.bus, c.t, DEFEAT_PAD[k], c.barDur, { kind: 'dark', level: 0.185, attack: 1.6, release: 2.3, cutoff: 580, rev: 0.42 });
  }

  // Slow held bass roots.
  playBass(c.bus, at(c, 0), DEFEAT_ROOTS[k], 3.4 * c.beat, { shape: 'sustain', velocity: 0.58, attack: 0.35, release: 1.2, cutoff: 240, rev: 0.1 });
  if (k === 3 || k === 7) {
    playBass(c.bus, at(c, 2), 'A2', 1.8 * c.beat, { shape: 'sustain', velocity: 0.5, attack: 0.25, release: 1.0, cutoff: 250, rev: 0.1 });
  }

  // Choir: somber "ooh" swells.
  if (k === 0) choir(c, 0, ['D4', 'F4', 'A4'], 6.8, 0.36, 'ooh', 2.0, 2.3, 0.68);
  if (k === 2) choir(c, 0, ['D4', 'F4', 'A4'], 6.8, 0.34, 'ooh', 1.8, 2.2, 0.68);
  if (k === 4) choir(c, 0, ['Bb3', 'D4', 'G4'], 6.8, 0.34, 'ooh', 1.8, 2.2, 0.68);
  if (k === 6) choir(c, 0, ['Bb3', 'E4', 'G4'], 3.8, 0.34, 'ooh', 1.4, 1.8, 0.68);
  if (k === 7) choir(c, 0, ['A3', 'E4', 'A4'], 3.8, 0.34, 'ooh', 1.2, 2.0, 0.68);

  // Descending string lament.
  for (const [beat, note, beats, vel] of DEFEAT_LAMENT[k]) {
    bowed(c, beat, note, beats, vel, { cutoff: 1150, rev: 0.52, pan: 0.02, attack: 0.24, release: 0.6 });
  }

  // Sparse lyre answering the lament.
  for (const [beat, note, vel] of DEFEAT_PLUCKS[k] ?? []) {
    pluck(c, beat, note, vel, 1.9, panFor(beat, 0.25), 0.46);
  }

  // Icy bell tolls and a hollow low gong at the phrase starts.
  if (k === 0) bell(c, 0, 'D5', 0.42, 3.9, -0.2, 0.68);
  if (k === 2) bell(c, 0, 'Bb4', 0.3, 3.6, 0.2, 0.68);
  if (k === 4) bell(c, 0, 'D5', 0.36, 3.8, -0.18, 0.68);
  if (k === 6) bell(c, 0, 'E5', 0.34, 3.6, 0.2, 0.68);
  if (k === 7) bell(c, 2, 'A4', 0.28, 3.4, -0.16, 0.68);
  if (k === 0 || k === 4) {
    playBell(c.bus, c.t, 'D3', { velocity: 0.3, decay: 4.6, ratio: 1.5, index: 0.8, brightness: 1700, rev: 0.55, pan: -0.1 });
  }

  // Distant funeral drum: one soft deep beat every other bar.
  if (k % 2 === 0) drum(c, 0, 'deep', k === 0 || k === 4 ? 0.42 : 0.3, 0, 0.32);
  if (k === 7) drum(c, 3.5, 'frame', 0.1, 0.14, 0.26);
}

/* ========================================================================== */
/* Mode table + session                                                       */
/* ========================================================================== */

export const MUSIC_DEFS: Readonly<Record<MusicMode, MusicDef>> = {
  menu: {
    bpm: 54, beatsPerBar: 4, barsPerLoop: 8, fadeIn: 1.8, fadeOut: 2.2, gain: 0.72,
    wind: { level: 0.032, cutoff: 520 },
    scheduleBar: scheduleMenu,
  },
  campaign: {
    bpm: 72, beatsPerBar: 4, barsPerLoop: 8, fadeIn: 1.4, fadeOut: 1.9, gain: 1.75,
    wind: { level: 0.026, cutoff: 560 },
    scheduleBar: scheduleCampaign,
  },
  battle: {
    bpm: 100, beatsPerBar: 4, barsPerLoop: 16, fadeIn: 0.8, fadeOut: 1.5, gain: 1.85,
    wind: { level: 0.017, cutoff: 480 },
    scheduleBar: scheduleBattle,
  },
  boss: {
    bpm: 126, beatsPerBar: 4, barsPerLoop: 16, fadeIn: 0.7, fadeOut: 1.4, gain: 1.5,
    wind: { level: 0.02, cutoff: 430 },
    scheduleBar: scheduleBoss,
  },
  victory: {
    bpm: 76, beatsPerBar: 4, barsPerLoop: 8, fadeIn: 0.7, fadeOut: 2.0, gain: 1.12,
    wind: { level: 0.02, cutoff: 640 },
    scheduleBar: scheduleVictory,
  },
  defeat: {
    bpm: 52, beatsPerBar: 4, barsPerLoop: 8, fadeIn: 1.1, fadeOut: 2.4, gain: 0.95,
    wind: { level: 0.038, cutoff: 430 },
    scheduleBar: scheduleDefeat,
  },
};

/** Fade-out duration an incoming mode should use when replacing `outgoing`. */
export function crossfadeOutSeconds(outgoing: MusicMode | null, incoming: MusicMode): number {
  if (!outgoing) return 0.6;
  if (incoming === 'victory' || incoming === 'defeat') return Math.min(MUSIC_DEFS[outgoing].fadeOut, 1.15);
  if (outgoing === 'victory' || outgoing === 'defeat') return 0.9;
  if (outgoing === 'battle' && incoming === 'boss') return 1.4;
  if (outgoing === 'boss' && incoming === 'battle') return 1.5;
  if (outgoing === 'menu' && incoming === 'campaign') return 2.0;
  if (outgoing === 'campaign' && incoming === 'menu') return 1.7;
  return Math.max(1.2, Math.min(2.0, MUSIC_DEFS[outgoing].fadeOut));
}

export interface MusicSessionOptions {
  mode: MusicMode;
  ctx: AudioContext;
  /** Music bus destination. */
  destination: AudioNode;
  /** Reverb chain input (the session's send gain connects here). */
  reverbInput: AudioNode;
  buffers: SharedBuffers;
  seed?: number;
  /** Called once the session has fully stopped and disconnected. */
  onEnded?: (session: MusicSession) => void;
}

/**
 * One playing score. Owns its output gain (for fade-in / crossfade), reverb
 * send, wind bed, RNG and look-ahead bar scheduler. Create via the engine.
 */
export class MusicSession {
  readonly mode: MusicMode;
  readonly out: GainNode;
  readonly def: MusicDef;
  readonly seed: number;

  private readonly ctx: AudioContext;
  private readonly rev: GainNode;
  private readonly bus: VoiceBus;
  private readonly rng: () => number;
  private readonly onEnded?: (session: MusicSession) => void;
  private readonly beat: number;
  private readonly barDur: number;
  private timer: ReturnType<typeof setInterval> | null = null;
  private finalizeTimer: ReturnType<typeof setTimeout> | null = null;
  private nextBarTime = 0;
  private barIndex = 0;
  private wind: WindHandle | null = null;
  private started = false;
  private stopping = false;
  private ended = false;

  /** Number of bars whose notes have been scheduled (diagnostics/tests). */
  barsScheduled = 0;

  constructor(opts: MusicSessionOptions) {
    this.mode = opts.mode;
    this.ctx = opts.ctx;
    this.def = MUSIC_DEFS[opts.mode];
    this.seed = opts.seed ?? 0x9e3779b9;
    this.rng = mulberry32(this.seed ^ (this.def.bpm * 7919 + this.def.barsPerLoop * 104729));
    this.onEnded = opts.onEnded;
    this.beat = 60 / this.def.bpm;
    this.barDur = this.beat * this.def.beatsPerBar;

    this.out = opts.ctx.createGain();
    this.out.gain.value = 0.0001;
    this.out.connect(opts.destination);
    // The reverb send is automated in lockstep with `out` so crossfades and
    // level changes apply to the wet signal too (otherwise reverb would linger
    // at full level while the dry session fades).
    this.rev = opts.ctx.createGain();
    this.rev.gain.value = 0.0001;
    this.rev.connect(opts.reverbInput);
    this.bus = makeVoiceBus(opts.ctx, this.out, this.rev, opts.buffers, this.rng);
  }

  /** Begin scheduling at `ctx.currentTime + 0.12s` with the mode's fade-in. */
  start(): void {
    if (this.started || this.stopping || this.ended) return;
    this.started = true;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const fadeIn = Math.max(0.05, this.def.fadeIn);
    this.nextBarTime = now + START_DELAY_SECONDS;
    this.barIndex = 0;

    try {
      this.out.gain.cancelScheduledValues(now);
      this.out.gain.setValueAtTime(0.0001, now);
      this.out.gain.linearRampToValueAtTime(this.def.gain, now + fadeIn);
      this.rev.gain.cancelScheduledValues(now);
      this.rev.gain.setValueAtTime(0.0001, now);
      this.rev.gain.linearRampToValueAtTime(1, now + fadeIn);
    } catch {
      this.out.gain.value = this.def.gain;
      this.rev.gain.value = 1;
    }

    if (this.def.wind) {
      try {
        this.wind = startWind(this.bus, now, {
          level: this.def.wind.level,
          cutoff: this.def.wind.cutoff,
          fadeIn: Math.max(1.6, this.def.fadeIn),
        });
      } catch {
        this.wind = null;
      }
    }

    this.tick();
    this.timer = setInterval(() => this.tick(), SCHEDULER_INTERVAL_MS);
  }

  /** Look-ahead scheduler: places every bar that starts inside the horizon. */
  private tick(): void {
    if (this.stopping || this.ended) return;
    const ctx = this.ctx;
    if (ctx.state === 'closed') {
      this.dispose();
      return;
    }
    const now = ctx.currentTime;
    const horizon = now + LOOKAHEAD_SECONDS;

    // If the timer was throttled (hidden tab) and we're far behind, jump the bar
    // grid forward instead of dumping a burst of stale bars into the present.
    if (this.nextBarTime < now - this.barDur) {
      const skip = Math.ceil((now - this.nextBarTime) / this.barDur);
      this.barIndex += skip;
      this.nextBarTime += skip * this.barDur;
    }

    let guard = 0;
    while (this.nextBarTime < horizon && guard++ < 8) {
      const barCtx: BarCtx = {
        bus: this.bus,
        bar: this.barIndex,
        t: this.nextBarTime,
        beat: this.beat,
        barDur: this.barDur,
        rng: this.rng,
      };
      try {
        this.def.scheduleBar(barCtx);
      } catch {
        // A scheduling hiccup in one bar must never break the whole score.
      }
      this.barsScheduled++;
      this.barIndex++;
      this.nextBarTime += this.barDur;
    }
  }

  /**
   * Fade the session out over `fadeSeconds`, then disconnect. Idempotent.
   * The scheduler stops immediately so no new notes start during the fade.
   */
  beginStop(fadeSeconds?: number): void {
    if (this.stopping || this.ended) return;
    this.stopping = true;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const now = this.ctx.currentTime;
    const fade = Math.max(0.05, fadeSeconds ?? this.def.fadeOut);
    try {
      this.out.gain.cancelScheduledValues(now);
      const current = Math.max(0.0001, this.out.gain.value);
      this.out.gain.setValueAtTime(current, now);
      this.out.gain.linearRampToValueAtTime(0.0001, now + fade);
      this.rev.gain.cancelScheduledValues(now);
      const revCurrent = Math.max(0.0001, this.rev.gain.value);
      this.rev.gain.setValueAtTime(revCurrent, now);
      this.rev.gain.linearRampToValueAtTime(0.0001, now + fade);
      this.wind?.stop(now + Math.max(0, fade - 0.45));
    } catch {
      // Ignore; the timeout below still disconnects the session.
    }
    this.finalizeTimer = setTimeout(() => {
      this.finalizeTimer = null;
      this.finalize();
    }, (fade + 0.4) * 1000);
  }

  /** Immediate teardown (engine dispose, context closed, etc.). */
  dispose(): void {
    if (this.ended) return;
    this.stopping = true;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.finalizeTimer !== null) {
      clearTimeout(this.finalizeTimer);
      this.finalizeTimer = null;
    }
    try {
      this.wind?.stop();
    } catch {
      // ignore
    }
    this.wind = null;
    this.finalize();
  }

  private finalize(): void {
    if (this.ended) return;
    this.ended = true;
    try {
      this.out.disconnect();
    } catch {
      // ignore
    }
    try {
      this.rev.disconnect();
    } catch {
      // ignore
    }
    try {
      this.onEnded?.(this);
    } catch {
      // ignore
    }
  }

  /** True until finalize() has run. */
  get alive(): boolean {
    return !this.ended;
  }

  /** True once beginStop/dispose has been called. */
  get isStopping(): boolean {
    return this.stopping;
  }
}

/** True for one of the six valid music modes. */
export function isMusicMode(value: unknown): value is MusicMode {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(MUSIC_DEFS, value);
}
