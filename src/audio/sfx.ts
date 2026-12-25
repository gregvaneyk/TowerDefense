/**
 * Frostfall — procedural sound effects.
 *
 * Each canonical SfxName is a small, original synthesis recipe using the
 * shared instruments (bells, horns, drums), simple decaying tones and filtered
 * noise gestures. `playSfxVoice` returns the approximate duration in seconds
 * so the engine can track concurrent voices.
 *
 * Everything is scaled by `opts.gain` and pitched by `opts.pitch` (rate-style
 * multiplier applied to frequencies), so the engine can add small random
 * variation and per-enemy pitch colour without changing the recipes.
 */

import { clamp, noteToMidi } from './dsp';
import {
  connectOut,
  playBell,
  playDrum,
  playLead,
  playNoise,
  playPad,
  playPluck,
  type BellOpts,
  type DrumKind,
  type LeadOpts,
  type NoiseOpts,
  type VoiceBus,
} from './synth';
import type { CanonicalSfxName } from './types';

export interface SfxVoiceOpts {
  /** Absolute AudioContext start time. Defaults to now + 12 ms. */
  when?: number;
  /** Linear gain multiplier around the recipe's designed level (1 = nominal). */
  gain?: number;
  /** Playback rate multiplier (1 = nominal). */
  pitch?: number;
}

interface ToneSpec {
  freq: number;
  endFreq?: number;
  type?: OscillatorType;
  attack?: number;
  decay: number;
  gain: number;
  pan?: number;
  rev?: number;
  /** Optional lowpass / highpass in Hz. */
  lp?: number;
  hp?: number;
  q?: number;
  detune?: number;
}

function tone(v: VoiceBus, t: number, spec: ToneSpec): void {
  const ctx = v.ctx;
  const osc = ctx.createOscillator();
  osc.type = spec.type ?? 'sine';
  osc.frequency.setValueAtTime(Math.max(10, spec.freq), t);
  if (spec.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(10, spec.endFreq), t + Math.max(0.02, spec.decay * 0.92));
  }
  if (spec.detune) osc.detune.value = spec.detune;
  const env = ctx.createGain();
  const attack = Math.max(0.002, spec.attack ?? 0.004);
  const end = t + attack + Math.max(0.02, spec.decay);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(Math.max(0.0003, spec.gain), t + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, end);

  let node: AudioNode = osc;
  if (spec.lp !== undefined) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = clamp(spec.lp, 60, 12000);
    lp.Q.value = spec.q ?? 0.7;
    node.connect(lp);
    node = lp;
  }
  if (spec.hp !== undefined) {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = clamp(spec.hp, 20, 12000);
    hp.Q.value = 0.6;
    node.connect(hp);
    node = hp;
  }
  node.connect(env);
  connectOut(v, env, spec.pan ?? 0, spec.rev ?? 0.15);
  osc.start(t);
  osc.stop(end + 0.08);
}

/**
 * Per-SFX output trim. Tuned with an analyser in Chrome so quiet chimes read
 * clearly and big moments feel proportional next to the music bed (default
 * volumes: music 0.62, SFX 0.72). 1 = recipe as written.
 */
export const SFX_LEVEL_TRIM: Readonly<Partial<Record<CanonicalSfxName, number>>> = {
  uiHover: 1.25,
  uiConfirm: 1.7,
  uiBack: 1.5,
  towerUpgrade: 1.9,
  towerSell: 1.35,
  coin: 1.45,
  frostCast: 1.12,
  frostChill: 2.0,
  hexPoison: 1.35,
  enemyDeath: 1.1,
  lifeLost: 1.1,
  waveClear: 1.65,
  bossSummon: 1.22,
  abilityStarfallCast: 1.7,
  abilityRally: 1.45,
  victoryStinger: 1.5,
};

/** Pitch a note name by a rate multiplier (so pitch jitter keeps recipes readable). */
function pit(note: string, pitch: number): number {
  return noteToMidi(note) + 12 * Math.log2(pitch);
}

/**
 * Play one sound effect. Returns its approximate duration in seconds, or 0 if
 * the name is unknown. Never throws for an unknown name; callers wrap audio
 * graph calls in try/catch at the engine boundary.
 */
export function playSfxVoice(v: VoiceBus, name: CanonicalSfxName, opts: SfxVoiceOpts = {}): number {
  const t = opts.when ?? v.ctx.currentTime + 0.012;
  const P = clamp(opts.pitch ?? 1, 0.5, 2.2);
  const g = clamp(opts.gain ?? 1, 0, 3) * (SFX_LEVEL_TRIM[name] ?? 1);

  // Bound helpers: every recipe stays declarative and gets gain/pitch applied centrally.
  const T = (offset: number, spec: ToneSpec): void =>
    tone(v, t + offset, {
      ...spec,
      freq: spec.freq * P,
      endFreq: spec.endFreq !== undefined ? spec.endFreq * P : undefined,
      gain: spec.gain * g,
      lp: spec.lp !== undefined ? spec.lp * P : undefined,
      hp: spec.hp !== undefined ? spec.hp * P : undefined,
    });
  const N = (offset: number, spec: NoiseOpts): void =>
    playNoise(v, t + offset, {
      ...spec,
      freq: spec.freq !== undefined ? spec.freq * P : undefined,
      freqEnd: spec.freqEnd !== undefined ? spec.freqEnd * P : undefined,
      peak: (spec.peak ?? 0.08) * g,
    });
  const B = (offset: number, note: string, velocity: number, decay: number, pan = 0, rev = 0.5, extra: BellOpts = {}): void =>
    playBell(v, t + offset, pit(note, P), { velocity: velocity * g, decay, pan, rev, ...extra });
  const H = (offset: number, note: string, dur: number, velocity: number, extra: LeadOpts = {}): void =>
    playLead(v, t + offset, pit(note, P), dur, { shape: 'horn', velocity: velocity * g, rev: 0.45, pan: 0, ...extra });
  const D = (offset: number, kind: DrumKind, velocity: number, pan = 0, rev = 0.15): void =>
    playDrum(v, t + offset, kind, { velocity: velocity * g, pan, rev });
  const PL = (offset: number, note: string, velocity: number, decay: number, pan = 0): void =>
    playPluck(v, t + offset, pit(note, P), { velocity: velocity * g, decay, pan, rev: 0.3 });

  switch (name) {
    /* ------------------------------ UI ------------------------------ */
    case 'uiClick': {
      T(0, { freq: 880, endFreq: 660, type: 'sine', decay: 0.075, gain: 0.14, lp: 3200, rev: 0.14 });
      T(0, { freq: 1760, endFreq: 1320, type: 'triangle', decay: 0.035, gain: 0.04, rev: 0.1 });
      N(0, { duration: 0.03, freq: 2600, q: 1.6, peak: 0.024, rev: 0.1 });
      return 0.1;
    }
    case 'uiHover': {
      T(0, { freq: 1568, endFreq: 1760, type: 'sine', decay: 0.05, gain: 0.032, rev: 0.2 });
      N(0, { duration: 0.05, attack: 0.012, freq: 3400, q: 2.2, peak: 0.018, rev: 0.18 });
      return 0.08;
    }
    case 'uiConfirm': {
      B(0, 'A5', 0.55, 0.9, -0.12, 0.45);
      B(0.085, 'D6', 0.45, 1.25, 0.14, 0.5);
      T(0, { freq: 220, type: 'triangle', decay: 0.3, gain: 0.05, rev: 0.1 });
      return 1.5;
    }
    case 'uiBack': {
      B(0, 'E5', 0.42, 0.55, 0.1, 0.4);
      B(0.075, 'A4', 0.4, 0.82, -0.1, 0.42);
      T(0, { freq: 330, endFreq: 220, type: 'triangle', decay: 0.12, gain: 0.04, lp: 900, rev: 0.1 });
      return 0.95;
    }
    case 'uiError': {
      T(0, { freq: 150, endFreq: 115, type: 'triangle', decay: 0.14, gain: 0.2, lp: 600, rev: 0.1 });
      T(0.12, { freq: 124, endFreq: 96, type: 'triangle', decay: 0.2, gain: 0.17, lp: 560, rev: 0.1 });
      N(0, { duration: 0.12, freq: 300, q: 0.7, peak: 0.05, rev: 0.08 });
      return 0.42;
    }
    case 'uiToggle': {
      T(0, { freq: 520, endFreq: 680, type: 'sine', decay: 0.06, gain: 0.1, rev: 0.12 });
      N(0, { duration: 0.025, freq: 3000, q: 1.5, peak: 0.018, rev: 0.08 });
      return 0.12;
    }

    /* ------------------------ Build & economy ----------------------- */
    case 'towerPlace': {
      T(0, { freq: 170, endFreq: 62, type: 'sine', decay: 0.26, gain: 0.3, rev: 0.16 });
      N(0.01, { duration: 0.16, freq: 320, q: 0.7, peak: 0.11, rev: 0.18 });
      PL(0.035, 'D3', 0.5, 1.0, -0.1);
      PL(0.085, 'A3', 0.4, 1.1, 0.14);
      B(0.12, 'D5', 0.26, 1.3, 0.1, 0.45);
      return 1.4;
    }
    case 'towerUpgrade': {
      const notes = ['D4', 'F4', 'A4', 'D5', 'F5', 'A5'];
      notes.forEach((note, i) => B(i * 0.065, note, 0.3 - i * 0.012, 1.4, i % 2 ? 0.16 : -0.16, 0.5));
      N(0, { duration: 0.42, attack: 0.28, freq: 500, freqEnd: 3200, q: 1.1, peak: 0.035, rev: 0.32 });
      T(0.05, { freq: 110, endFreq: 220, type: 'triangle', decay: 0.38, gain: 0.1, lp: 800, rev: 0.12 });
      return 1.9;
    }
    case 'towerSell': {
      T(0, { freq: 392, endFreq: 262, type: 'triangle', decay: 0.2, gain: 0.09, lp: 1200, rev: 0.14 });
      T(0.06, { freq: 1976, type: 'sine', decay: 0.16, gain: 0.075, rev: 0.22 });
      T(0.13, { freq: 2637, type: 'sine', decay: 0.22, gain: 0.06, rev: 0.24 });
      N(0.05, { duration: 0.06, freq: 5000, q: 1.5, peak: 0.018, rev: 0.15 });
      return 0.65;
    }
    case 'coin': {
      T(0, { freq: 1976, type: 'sine', decay: 0.16, gain: 0.07, rev: 0.22 });
      T(0.065, { freq: 2637, type: 'sine', decay: 0.22, gain: 0.055, rev: 0.24 });
      N(0, { duration: 0.04, freq: 6000, q: 1.6, peak: 0.014, rev: 0.15 });
      return 0.42;
    }

    /* --------------------------- Towers ----------------------------- */
    case 'arrowShot': {
      T(0, { freq: 330, endFreq: 130, type: 'sawtooth', decay: 0.08, gain: 0.085, lp: 1500, rev: 0.12 });
      N(0, { duration: 0.17, attack: 0.012, freq: 2800, freqEnd: 900, q: 1.3, peak: 0.1, rev: 0.16 });
      T(0.01, { freq: 1900, endFreq: 1200, type: 'triangle', decay: 0.045, gain: 0.03, rev: 0.12 });
      return 0.22;
    }
    case 'arrowCrit': {
      T(0, { freq: 380, endFreq: 140, type: 'sawtooth', decay: 0.08, gain: 0.09, lp: 1700, rev: 0.12 });
      N(0, { duration: 0.18, attack: 0.008, freq: 3400, freqEnd: 1100, q: 1.2, peak: 0.11, rev: 0.18 });
      B(0.012, 'E6', 0.36, 0.5, 0.1, 0.4);
      T(0.02, { freq: 2400, endFreq: 3600, type: 'sine', decay: 0.08, gain: 0.05, rev: 0.2 });
      return 0.55;
    }
    case 'mortarLaunch': {
      T(0, { freq: 125, endFreq: 50, type: 'sine', decay: 0.26, gain: 0.3, rev: 0.16 });
      N(0.02, { duration: 0.32, attack: 0.05, freq: 420, freqEnd: 1700, q: 1.0, peak: 0.1, rev: 0.2 });
      T(0.02, { freq: 70, type: 'triangle', decay: 0.3, gain: 0.1, lp: 300, rev: 0.1 });
      return 0.45;
    }
    case 'mortarExplosion': {
      N(0, { duration: 0.55, attack: 0.006, freq: 1400, freqEnd: 160, filterType: 'lowpass', q: 0.8, peak: 0.34, rev: 0.26 });
      T(0, { freq: 96, endFreq: 30, type: 'sine', decay: 0.55, gain: 0.42, rev: 0.14 });
      N(0.01, { duration: 0.28, freq: 760, q: 0.6, peak: 0.18, rev: 0.22 });
      N(0.015, { duration: 0.14, freq: 2400, q: 0.8, peak: 0.07, rev: 0.24 });
      T(0.02, { freq: 58, endFreq: 34, type: 'triangle', decay: 0.4, gain: 0.16, lp: 250, rev: 0.1 });
      return 0.95;
    }
    case 'frostCast': {
      N(0, { duration: 0.22, attack: 0.01, freq: 3600, freqEnd: 6000, q: 2.2, peak: 0.075, rev: 0.36 });
      B(0, 'D6', 0.3, 0.8, -0.16, 0.5);
      B(0.035, 'A5', 0.3, 0.9, 0.16, 0.52);
      T(0, { freq: 1700, endFreq: 2500, type: 'sine', decay: 0.11, gain: 0.055, rev: 0.3 });
      T(0, { freq: 150, endFreq: 90, type: 'sine', decay: 0.18, gain: 0.12, rev: 0.1 });
      return 0.85;
    }
    case 'frostChill': {
      N(0.02, { duration: 0.36, attack: 0.07, freq: 1900, freqEnd: 800, q: 1.6, peak: 0.055, rev: 0.42 });
      B(0.02, 'E6', 0.2, 0.6, 0.14, 0.55);
      B(0.09, 'A5', 0.18, 0.7, -0.14, 0.55);
      return 0.8;
    }
    case 'lightningChain': {
      for (let i = 0; i < 3; i++) {
        const at = i * 0.07;
        const fall = 1 + i * 0.22;
        N(at, { duration: 0.06, attack: 0.001, freq: 3000 / fall, q: 0.6, peak: 0.15 - i * 0.03, rev: 0.22 });
        N(at + 0.005, { duration: 0.2, attack: 0.004, freq: 2200 / fall, freqEnd: 900 / fall, q: 1.7, peak: 0.11 - i * 0.02, rev: 0.28 });
        T(at, { freq: 1500 / fall, endFreq: 220 / fall, type: 'sawtooth', decay: 0.1, gain: 0.06, lp: 2600, rev: 0.16 });
      }
      T(0, { freq: 90, endFreq: 45, type: 'sine', decay: 0.22, gain: 0.2, rev: 0.1 });
      return 0.5;
    }
    case 'hexCast': {
      T(0, { freq: 185, endFreq: 120, type: 'triangle', decay: 0.32, gain: 0.14, lp: 650, rev: 0.2 });
      T(0, { freq: 196, endFreq: 128, type: 'triangle', decay: 0.34, gain: 0.11, lp: 650, rev: 0.2, detune: 8 });
      N(0, { duration: 0.3, attack: 0.05, freq: 620, freqEnd: 280, q: 1.8, peak: 0.06, rev: 0.32 });
      B(0.05, 'G4', 0.22, 0.7, 0.12, 0.5, { ratio: 2.1, index: 0.9 });
      return 0.7;
    }
    case 'hexPoison': {
      N(0, { duration: 0.4, attack: 0.06, freq: 900, freqEnd: 360, q: 2.0, peak: 0.055, rev: 0.3 });
      [0.03, 0.14, 0.23].forEach((offset, i) => {
        T(offset, { freq: 210 - i * 25, endFreq: 130 - i * 14, type: 'sine', decay: 0.1, gain: 0.075, rev: 0.15 });
      });
      return 0.55;
    }

    /* --------------------------- Enemies ---------------------------- */
    case 'enemyDeath': {
      N(0, { duration: 0.14, attack: 0.004, freq: 780, freqEnd: 300, q: 1.0, peak: 0.1, rev: 0.16 });
      T(0, { freq: 240, endFreq: 72, type: 'sine', decay: 0.15, gain: 0.16, rev: 0.12 });
      N(0.015, { duration: 0.09, attack: 0.003, freq: 1800, freqEnd: 700, q: 1.4, peak: 0.045, rev: 0.16 });
      return 0.28;
    }
    case 'enemyDeathHeavy': {
      N(0, { duration: 0.3, attack: 0.004, freq: 480, freqEnd: 150, filterType: 'lowpass', q: 0.8, peak: 0.2, rev: 0.2 });
      T(0, { freq: 150, endFreq: 46, type: 'sine', decay: 0.34, gain: 0.3, rev: 0.14 });
      N(0.02, { duration: 0.14, attack: 0.004, freq: 1300, freqEnd: 400, q: 1.1, peak: 0.07, rev: 0.2 });
      T(0.02, { freq: 74, type: 'triangle', decay: 0.3, gain: 0.12, lp: 280, rev: 0.12 });
      return 0.55;
    }
    case 'enemyLeak': {
      N(0, { duration: 0.08, attack: 0.001, freq: 2300, q: 0.6, peak: 0.13, rev: 0.28 });
      N(0.01, { duration: 0.5, attack: 0.01, freq: 900, freqEnd: 180, filterType: 'lowpass', q: 0.8, peak: 0.14, rev: 0.25 });
      T(0, { freq: 120, endFreq: 38, type: 'sine', decay: 0.5, gain: 0.34, rev: 0.16 });
      B(0.03, 'D4', 0.34, 1.2, -0.1, 0.55, { ratio: 1.6, index: 0.9 });
      return 1.1;
    }
    case 'lifeLost': {
      B(0, 'A3', 0.36, 1.5, 0, 0.55, { ratio: 1.5, index: 0.75 });
      B(0.14, 'F3', 0.3, 1.5, 0.1, 0.55, { ratio: 1.5, index: 0.7 });
      T(0, { freq: 110, endFreq: 73, type: 'sine', decay: 0.6, gain: 0.2, rev: 0.18 });
      return 1.8;
    }

    /* ------------------------ Waves & bosses ------------------------ */
    case 'waveHorn': {
      H(0, 'D3', 0.52, 0.82, { cutoff: 860, rev: 0.52, pan: -0.22 });
      H(0, 'D3', 0.52, 0.7, { cutoff: 820, rev: 0.5, pan: 0.22, vibrato: 3 });
      H(0, 'D2', 0.52, 0.55, { cutoff: 500, rev: 0.35 });
      H(0.46, 'A3', 0.95, 0.86, { cutoff: 1000, rev: 0.54, pan: -0.2 });
      H(0.46, 'A3', 0.95, 0.72, { cutoff: 950, rev: 0.52, pan: 0.2, vibrato: 3 });
      H(0.46, 'A2', 0.95, 0.65, { cutoff: 560, rev: 0.36 });
      B(0.5, 'D5', 0.24, 2.4, 0, 0.6);
      N(0, { duration: 0.8, attack: 0.4, freq: 320, freqEnd: 1100, q: 1.0, peak: 0.035, rev: 0.4 });
      return 2.3;
    }
    case 'waveClear': {
      ['D5', 'F#5', 'A5', 'D6'].forEach((note, i) => B(i * 0.085, note, 0.32 - i * 0.02, 1.9, i % 2 ? 0.18 : -0.18, 0.58));
      H(0.02, 'D4', 0.7, 0.34, { cutoff: 950, rev: 0.48, pan: 0.04 });
      N(0.05, { duration: 0.9, attack: 0.35, freq: 1600, freqEnd: 4200, q: 1.4, peak: 0.03, rev: 0.45 });
      T(0.04, { freq: 73, type: 'sine', decay: 0.35, gain: 0.12, rev: 0.12 });
      return 2.2;
    }
    case 'bossRoar': {
      T(0, { freq: 74, endFreq: 48, type: 'sawtooth', decay: 1.3, gain: 0.22, lp: 420, q: 2.2, rev: 0.34 });
      T(0.03, { freq: 78, endFreq: 52, type: 'sawtooth', decay: 1.25, gain: 0.18, lp: 440, q: 2.0, rev: 0.34, detune: 14 });
      T(0, { freq: 140, endFreq: 84, type: 'sawtooth', decay: 1.0, gain: 0.11, lp: 760, q: 1.5, rev: 0.36, detune: -10 });
      N(0.05, { duration: 1.3, attack: 0.16, freq: 260, freqEnd: 620, q: 1.4, peak: 0.16, rev: 0.38 });
      T(0, { freq: 56, endFreq: 34, type: 'sine', decay: 1.5, gain: 0.36, rev: 0.16 });
      N(0.02, { duration: 0.25, attack: 0.005, freq: 900, freqEnd: 300, q: 0.8, peak: 0.1, rev: 0.3 });
      return 2.4;
    }
    case 'bossEnrage': {
      T(0, { freq: 86, endFreq: 168, type: 'sawtooth', decay: 1.1, gain: 0.2, lp: 780, q: 1.8, rev: 0.32 });
      T(0.02, { freq: 92, endFreq: 178, type: 'sawtooth', decay: 1.1, gain: 0.16, lp: 820, q: 1.6, rev: 0.32, detune: 12 });
      N(0, { duration: 1.15, attack: 0.35, freq: 380, freqEnd: 2100, q: 1.3, peak: 0.13, rev: 0.36 });
      T(0.95, { freq: 95, endFreq: 35, type: 'sine', decay: 0.75, gain: 0.36, rev: 0.16 });
      N(0.95, { duration: 0.5, attack: 0.005, freq: 1000, freqEnd: 200, filterType: 'lowpass', q: 0.7, peak: 0.2, rev: 0.28 });
      return 2.2;
    }
    case 'bossSummon': {
      N(0, { duration: 1.15, attack: 0.5, freq: 380, freqEnd: 1900, q: 1.5, peak: 0.085, rev: 0.48 });
      B(0.5, 'D5', 0.28, 1.7, -0.2, 0.62);
      B(0.62, 'Eb5', 0.26, 1.9, 0.2, 0.62);
      B(0.9, 'A4', 0.2, 1.9, 0, 0.62);
      T(0, { freq: 72, endFreq: 46, type: 'sine', decay: 0.9, gain: 0.22, rev: 0.16 });
      T(0.2, { freq: 150, endFreq: 240, type: 'triangle', decay: 0.8, gain: 0.06, lp: 700, rev: 0.36 });
      return 2.4;
    }
    case 'bossDeath': {
      N(0, { duration: 1.25, attack: 0.012, freq: 1400, freqEnd: 70, filterType: 'lowpass', q: 0.8, peak: 0.36, rev: 0.3 });
      T(0, { freq: 84, endFreq: 27, type: 'sine', decay: 1.7, gain: 0.46, rev: 0.16 });
      T(0.02, { freq: 120, endFreq: 42, type: 'sawtooth', decay: 1.2, gain: 0.12, lp: 520, rev: 0.25 });
      N(0.04, { duration: 0.22, attack: 0.002, freq: 2600, freqEnd: 1300, q: 0.9, peak: 0.11, rev: 0.38 });
      B(0.25, 'D4', 0.44, 3.4, -0.14, 0.6, { ratio: 1.5, index: 0.9, brightness: 2200 });
      B(0.3, 'A4', 0.3, 3.0, 0.16, 0.62, { ratio: 1.5, index: 0.8 });
      T(0.2, { freq: 196, endFreq: 86, type: 'sawtooth', decay: 1.5, gain: 0.075, lp: 620, rev: 0.4, detune: -12 });
      T(0.22, { freq: 185, endFreq: 82, type: 'sawtooth', decay: 1.55, gain: 0.07, lp: 600, rev: 0.4, detune: 9 });
      B(1.45, 'A5', 0.28, 2.2, 0.18, 0.65);
      B(1.58, 'D6', 0.24, 2.4, -0.18, 0.65);
      N(1.5, { duration: 1.0, attack: 0.45, freq: 900, freqEnd: 3600, q: 1.4, peak: 0.045, rev: 0.5 });
      return 3.6;
    }

    /* -------------------------- Abilities --------------------------- */
    case 'abilityNova': {
      N(0, { duration: 0.5, attack: 0.008, freq: 5200, freqEnd: 900, q: 1.1, peak: 0.17, rev: 0.4 });
      T(0, { freq: 150, endFreq: 42, type: 'sine', decay: 0.6, gain: 0.32, rev: 0.16 });
      B(0, 'D6', 0.4, 1.5, -0.2, 0.58);
      B(0.05, 'A5', 0.36, 1.6, 0.2, 0.58);
      B(0.1, 'E6', 0.28, 1.7, 0, 0.6);
      N(0.06, { duration: 0.6, attack: 0.06, freq: 2600, freqEnd: 6500, q: 2.0, peak: 0.05, rev: 0.52 });
      T(0, { freq: 1900, endFreq: 360, type: 'sine', decay: 0.26, gain: 0.055, rev: 0.36 });
      return 2.2;
    }
    case 'abilityStarfallCast': {
      N(0, { duration: 0.78, attack: 0.55, freq: 800, freqEnd: 4800, q: 1.5, peak: 0.075, rev: 0.5 });
      T(0, { freq: 440, endFreq: 1760, type: 'sine', attack: 0.25, decay: 0.55, gain: 0.06, rev: 0.45 });
      T(0.02, { freq: 660, endFreq: 2640, type: 'triangle', attack: 0.28, decay: 0.5, gain: 0.035, rev: 0.48 });
      B(0.22, 'A5', 0.26, 1.3, -0.18, 0.6);
      B(0.42, 'E6', 0.28, 1.4, 0.18, 0.62);
      B(0.58, 'A6', 0.24, 1.3, 0, 0.62);
      return 1.35;
    }
    case 'abilityStarfallImpact': {
      N(0, { duration: 0.8, attack: 0.005, freq: 1500, freqEnd: 120, filterType: 'lowpass', q: 0.8, peak: 0.36, rev: 0.3 });
      T(0, { freq: 104, endFreq: 28, type: 'sine', decay: 0.95, gain: 0.48, rev: 0.18 });
      N(0.01, { duration: 0.5, attack: 0.004, freq: 2900, freqEnd: 700, q: 1.0, peak: 0.14, rev: 0.42 });
      B(0.02, 'D6', 0.34, 2.0, -0.2, 0.62);
      B(0.06, 'A6', 0.28, 2.1, 0.22, 0.64);
      H(0.1, 'D3', 0.75, 0.5, { cutoff: 640, rev: 0.42 });
      N(0.2, { duration: 0.9, attack: 0.3, freq: 800, freqEnd: 3800, q: 1.4, peak: 0.04, rev: 0.5 });
      return 2.6;
    }
    case 'abilityRally': {
      H(0, 'D4', 0.3, 0.66, { cutoff: 1250, rev: 0.46, pan: -0.14 });
      H(0.16, 'A4', 0.3, 0.7, { cutoff: 1300, rev: 0.46, pan: 0.14 });
      H(0.32, 'D5', 0.85, 0.76, { cutoff: 1400, rev: 0.5, vibrato: 6 });
      H(0.32, 'D4', 0.85, 0.52, { cutoff: 900, rev: 0.42 });
      playPad(v, t + 0.02, ['D3', 'A3', 'D4'], 1.1, { kind: 'warm', level: 0.08 * g, attack: 0.18, release: 0.6, cutoff: 1100, rev: 0.4 });
      B(0.34, 'A5', 0.3, 1.4, -0.2, 0.58);
      B(0.44, 'D6', 0.26, 1.6, 0.2, 0.6);
      D(0.34, 'frame', 0.34, 0.1, 0.22);
      D(0.56, 'frame', 0.28, -0.1, 0.22);
      D(0.34, 'kick', 0.3, 0, 0.14);
      return 2.7;
    }

    /* --------------------------- Stingers --------------------------- */
    case 'victoryStinger': {
      ['D5', 'F#5', 'A5', 'D6'].forEach((note, i) => B(i * 0.09, note, 0.38 - i * 0.02, 2.3, i % 2 ? 0.2 : -0.2, 0.6));
      H(0, 'D4', 0.22, 0.6, { cutoff: 1200, rev: 0.42, pan: -0.1 });
      H(0.16, 'F#4', 0.22, 0.64, { cutoff: 1250, rev: 0.42, pan: 0.1 });
      H(0.32, 'A4', 0.3, 0.68, { cutoff: 1300, rev: 0.44, pan: -0.06 });
      H(0.56, 'D5', 1.15, 0.76, { cutoff: 1450, rev: 0.5, vibrato: 6 });
      H(0.56, 'D4', 1.15, 0.5, { cutoff: 900, rev: 0.42 });
      playPad(v, t, ['D3', 'A3', 'D4', 'F#4'], 1.6, { kind: 'warm', level: 0.11 * g, attack: 0.12, release: 1.2, cutoff: 1200, rev: 0.45 });
      D(0, 'deep', 0.5, 0, 0.28);
      D(0.56, 'deep', 0.42, 0, 0.28);
      D(0, 'crash', 0.3, -0.1, 0.34);
      N(0.55, { duration: 1.2, attack: 0.35, freq: 1800, freqEnd: 4800, q: 1.3, peak: 0.04, rev: 0.5 });
      return 3.3;
    }
    case 'defeatStinger': {
      B(0, 'D3', 0.46, 4.2, -0.1, 0.6, { ratio: 1.5, index: 0.85, brightness: 1800 });
      B(0.06, 'A3', 0.3, 3.6, 0.14, 0.62, { ratio: 1.5, index: 0.8 });
      H(0, 'A3', 0.6, 0.58, { cutoff: 760, rev: 0.5, pan: 0.04 });
      H(0.56, 'F3', 0.68, 0.54, { cutoff: 720, rev: 0.5, pan: 0.04 });
      H(1.2, 'D3', 1.5, 0.52, { cutoff: 680, rev: 0.52, pan: 0.04 });
      T(0, { freq: 56, endFreq: 36, type: 'sine', decay: 2.0, gain: 0.28, rev: 0.2 });
      N(0, { duration: 1.8, attack: 0.7, freq: 380, freqEnd: 160, filterType: 'lowpass', q: 0.8, peak: 0.08, rev: 0.42 });
      return 3.8;
    }

    default:
      return 0;
  }
}
