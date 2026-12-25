/**
 * Frostfall — procedural instruments.
 *
 * Every voice here is built from oscillators, generated noise buffers and
 * filters; there are no samples or external assets. Instruments are shared by
 * the music scheduler (music.ts) and the SFX voices (sfx.ts). They are written
 * defensively: a bad parameter or a missing optional browser node must never
 * throw out of the audio graph.
 */

import { clamp, midiToHz, noteToMidi, TAU } from './dsp';

/* -------------------------------------------------------------------------- */
/* Shared types                                                               */
/* -------------------------------------------------------------------------- */

export interface SharedBuffers {
  /** 2 s white-noise one-shot source. */
  white: AudioBuffer;
  /** Seamless stereo pink-noise wind bed. */
  wind: AudioBuffer;
}

export interface VoiceBus {
  ctx: AudioContext;
  /** Dry destination (session output for music, SFX bus for effects). */
  out: AudioNode;
  /** Reverb send destination. */
  rev: AudioNode;
  rng: () => number;
  buffers: SharedBuffers;
}

export function makeVoiceBus(
  ctx: AudioContext,
  out: AudioNode,
  rev: AudioNode,
  buffers: SharedBuffers,
  rng: () => number,
): VoiceBus {
  return { ctx, out, rev, rng, buffers };
}

/* -------------------------------------------------------------------------- */
/* Node helpers                                                               */
/* -------------------------------------------------------------------------- */

function gainNode(ctx: AudioContext, value = 1): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

function filterNode(ctx: AudioContext, type: BiquadFilterType, frequency: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = clamp(frequency, 20, 18000);
  f.Q.value = q;
  return f;
}

function startOsc(
  ctx: AudioContext,
  type: OscillatorType,
  frequency: number,
  startAt: number,
  stopAt: number,
  detune = 0,
): OscillatorNode {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(8, frequency), startAt);
  if (detune !== 0) osc.detune.setValueAtTime(detune, startAt);
  osc.start(startAt);
  osc.stop(stopAt);
  return osc;
}

function connectPanned(ctx: AudioContext, source: AudioNode, dest: AudioNode, pan: number): void {
  if (Math.abs(pan) > 0.001) {
    try {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      source.connect(panner);
      panner.connect(dest);
      return;
    } catch {
      // StereoPanner unavailable — fall through to a centred connection.
    }
  }
  source.connect(dest);
}

/** Connect a finished voice (post-envelope) to the dry bus and optional reverb send. */
export function connectOut(v: VoiceBus, node: AudioNode, pan: number, rev: number): void {
  connectPanned(v.ctx, node, v.out, pan);
  if (rev > 0.001) {
    const send = gainNode(v.ctx, rev);
    // Pan the reverb send too so wide voices stay wide in the hall.
    connectPanned(v.ctx, node, send, pan * 0.75);
    send.connect(v.rev);
  }
}

/** Attack -> hold -> linear release envelope. Returns the absolute end time. */
function adsr(param: AudioParam, t: number, peak: number, attack: number, holdEnd: number, release: number): number {
  const a = Math.max(0.004, attack);
  const attackEnd = t + a;
  const releaseStart = Math.max(attackEnd, holdEnd);
  const end = releaseStart + Math.max(0.03, release);
  const level = Math.max(0.0002, peak);
  param.setValueAtTime(0.0001, t);
  param.linearRampToValueAtTime(level, attackEnd);
  if (releaseStart > attackEnd + 0.002) param.setValueAtTime(level, releaseStart);
  param.linearRampToValueAtTime(0.0001, end);
  return end;
}

/** Percussive attack -> exponential decay envelope. Returns the absolute end time. */
function percEnvelope(param: AudioParam, t: number, peak: number, attack: number, duration: number): number {
  const a = Math.max(0.001, attack);
  const end = t + Math.max(duration, a + 0.02);
  param.setValueAtTime(0.0001, t);
  param.linearRampToValueAtTime(Math.max(0.0002, peak), t + a);
  param.exponentialRampToValueAtTime(0.0001, end);
  return end;
}

function startNoise(v: VoiceBus, t: number, seconds: number): AudioBufferSourceNode {
  const src = v.ctx.createBufferSource();
  src.buffer = v.buffers.white;
  src.loop = true;
  const offset = v.rng() * Math.max(0, v.buffers.white.duration - 0.15);
  src.start(t, offset);
  src.stop(t + seconds + 0.08);
  return src;
}

/* -------------------------------------------------------------------------- */
/* Pluck — lyre / harp / muted strings                                        */
/* -------------------------------------------------------------------------- */

export interface PluckOpts {
  velocity?: number;
  decay?: number;
  brightness?: number;
  pan?: number;
  rev?: number;
}

/**
 * Additive-ish plucked string: triangle + sine fundamental with a couple of
 * decaying upper partials through a closing lowpass. Used for the lyre/harp.
 */
export function playPluck(v: VoiceBus, t: number, note: string | number, opts: PluckOpts = {}): void {
  const ctx = v.ctx;
  const f = midiToHz(noteToMidi(note));
  const vel = clamp(opts.velocity ?? 0.6, 0, 2);
  const decay = clamp(opts.decay ?? 1.2, 0.12, 4);
  const peak = 0.12 * vel;
  const end = t + decay + 0.1;

  const lp = filterNode(ctx, 'lowpass', 2400, 0.7);
  const bright = clamp(f * (opts.brightness ?? 5.5), 800, 5200);
  lp.frequency.setValueAtTime(bright, t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(420, Math.min(bright, f * 2.3)), t + decay * 0.8);

  const env = gainNode(ctx, 0.0001);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(peak, t + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  lp.connect(env);
  connectOut(v, env, opts.pan ?? 0, opts.rev ?? 0.3);

  const partials: Array<[number, OscillatorType, number]> = [
    [1, 'triangle', 0.36],
    [1, 'sine', 0.28],
    [2, 'sine', 0.15],
    [3.01, 'sine', 0.065],
    [4.03, 'sine', 0.03],
  ];
  for (const [ratio, type, amp] of partials) {
    const osc = startOsc(ctx, type, f * ratio, t, end, ratio === 1 ? -2 : 2);
    const g = gainNode(ctx, amp);
    osc.connect(g);
    g.connect(lp);
  }
}

/* -------------------------------------------------------------------------- */
/* Glass bell — celesta / frozen chime                                        */
/* -------------------------------------------------------------------------- */

export interface BellOpts {
  velocity?: number;
  decay?: number;
  pan?: number;
  rev?: number;
  ratio?: number;
  index?: number;
  brightness?: number;
}

/** FM glass bell: sine carrier, inharmonic modulator, decaying modulation index. */
export function playBell(v: VoiceBus, t: number, note: string | number, opts: BellOpts = {}): void {
  const ctx = v.ctx;
  const f = midiToHz(noteToMidi(note));
  const vel = clamp(opts.velocity ?? 0.5, 0, 2);
  const decay = clamp(opts.decay ?? 2.8, 0.2, 6);
  const peak = 0.075 * vel;
  const end = t + decay + 0.12;
  // High notes get a gentler index so the bell stays glassy rather than shrill.
  const registerRelief = clamp(1.25 - Math.max(0, f - 400) / 1800, 0.35, 1.25);
  const indexHz = f * (opts.index ?? 1.25) * registerRelief;

  const carrier = ctx.createOscillator();
  carrier.type = 'sine';
  carrier.frequency.setValueAtTime(f, t);

  const mod = ctx.createOscillator();
  mod.type = 'sine';
  mod.frequency.setValueAtTime(f * (opts.ratio ?? 2.76), t);
  const modDepth = gainNode(ctx, indexHz);
  modDepth.gain.setValueAtTime(Math.max(1, indexHz), t);
  modDepth.gain.exponentialRampToValueAtTime(Math.max(0.5, indexHz * 0.035), t + decay * 0.5);
  mod.connect(modDepth);
  modDepth.connect(carrier.frequency);

  const env = gainNode(ctx, 0.0001);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(peak, t + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

  const lp = filterNode(ctx, 'lowpass', clamp(opts.brightness ?? 3500, 500, 8000), 0.5);
  carrier.connect(env);
  env.connect(lp);

  // A pure upper partial gives the "ice" glint without adding a lot of energy.
  const shimmer = startOsc(ctx, 'sine', f * 2.004, t, end, 0);
  const shimmerGain = gainNode(ctx, 0.0001);
  shimmerGain.gain.setValueAtTime(0.0001, t);
  shimmerGain.gain.linearRampToValueAtTime(peak * 0.2, t + 0.004);
  shimmerGain.gain.exponentialRampToValueAtTime(0.0001, t + decay * 0.55);
  shimmer.connect(shimmerGain);
  shimmerGain.connect(lp);

  connectOut(v, lp, opts.pan ?? 0, opts.rev ?? 0.55);
  carrier.start(t);
  carrier.stop(end);
  mod.start(t);
  mod.stop(end);
}

/* -------------------------------------------------------------------------- */
/* Pads — warm / dark string beds                                             */
/* -------------------------------------------------------------------------- */

export interface PadOpts {
  kind?: 'warm' | 'dark' | 'bright';
  level?: number;
  attack?: number;
  release?: number;
  cutoff?: number;
  pan?: number;
  rev?: number;
  spread?: number;
  movement?: number;
}

/** Soft detuned saw/triangle chord bed with a slowly breathing lowpass. */
export function playPad(v: VoiceBus, t: number, notes: Array<string | number>, durSec: number, opts: PadOpts = {}): void {
  if (notes.length === 0) return;
  const ctx = v.ctx;
  const kind = opts.kind ?? 'dark';
  const attack = opts.attack ?? 1.4;
  const release = opts.release ?? 2.0;
  const holdEnd = t + Math.max(0.06, durSec);
  const stopAt = holdEnd + Math.max(0.03, release) + 0.15;
  const cutoff = clamp(opts.cutoff ?? (kind === 'dark' ? 560 : kind === 'warm' ? 1050 : 1500), 120, 5000);
  const peak = opts.level ?? (kind === 'dark' ? 0.19 : 0.17);

  const lp = filterNode(ctx, 'lowpass', cutoff, 0.5);
  const movement = opts.movement ?? 0.22;
  if (movement > 0.001) {
    const lfo = startOsc(ctx, 'sine', 0.07 + v.rng() * 0.06, t, stopAt, 0);
    const lfoGain = gainNode(ctx, cutoff * movement);
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
  }
  const env = gainNode(ctx, 0.0001);
  adsr(env.gain, t, peak, Math.min(attack, Math.max(0.05, durSec)), holdEnd, release);
  lp.connect(env);
  connectOut(v, env, opts.pan ?? 0, opts.rev ?? 0.35);

  const norm = 1 / Math.sqrt(Math.max(1, notes.length));
  const spread = opts.spread ?? 0.4;
  notes.forEach((note, i) => {
    const midi = noteToMidi(note);
    const f = midiToHz(midi);
    const register = clamp(1.15 - Math.max(0, midi - 52) * 0.016, 0.55, 1.15);
    const pan = notes.length > 1 ? ((i / (notes.length - 1)) * 2 - 1) * spread : 0;
    const noteGain = gainNode(ctx, norm * register);
    connectPanned(ctx, noteGain, lp, pan);

    const tri = startOsc(ctx, 'triangle', f, t, stopAt, -5 + (v.rng() - 0.5) * 3);
    const triGain = gainNode(ctx, 0.4);
    tri.connect(triGain);
    triGain.connect(noteGain);

    const saw = startOsc(ctx, 'sawtooth', f, t, stopAt, 6 + (v.rng() - 0.5) * 4);
    const sawGain = gainNode(ctx, kind === 'dark' ? 0.25 : kind === 'warm' ? 0.13 : 0.17);
    saw.connect(sawGain);
    sawGain.connect(noteGain);

    if (kind === 'warm') {
      const sub = startOsc(ctx, 'sine', f / 2, t, stopAt, 0);
      const subGain = gainNode(ctx, 0.16);
      sub.connect(subGain);
      subGain.connect(noteGain);
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Choir — formant-filtered voices                                            */
/* -------------------------------------------------------------------------- */

export type ChoirVowel = 'ooh' | 'oh' | 'ah';

export interface ChoirOpts {
  velocity?: number;
  attack?: number;
  release?: number;
  pan?: number;
  rev?: number;
  spread?: number;
  vowel?: ChoirVowel;
  brightness?: number;
}

const VOWEL_FORMANTS: Record<ChoirVowel, [number, number]> = {
  ooh: [360, 760],
  oh: [500, 900],
  ah: [700, 1120],
};

/**
 * Distant, dark wordless choir: detuned saw/triangle voices through a vowel
 * formant network (two bandpasses + a soft lowpass body), slow attack, wide
 * reverb. Used for the "distant choir" pads and the boss's dissonant cluster.
 */
export function playChoir(v: VoiceBus, t: number, notes: Array<string | number>, durSec: number, opts: ChoirOpts = {}): void {
  if (notes.length === 0) return;
  const ctx = v.ctx;
  const attack = opts.attack ?? 1.7;
  const release = opts.release ?? 2.0;
  const holdEnd = t + Math.max(0.06, durSec);
  const stopAt = holdEnd + Math.max(0.03, release) + 0.15;
  const peak = (opts.velocity ?? 0.5) * 0.22;
  const vowel = VOWEL_FORMANTS[opts.vowel ?? 'ooh'];

  const input = gainNode(ctx, 1);
  const mix = gainNode(ctx, 1);

  // Vowel formant network. Low Q keeps the vowels soft and "far away".
  const f1 = filterNode(ctx, 'bandpass', vowel[0], 1.15);
  const f1g = gainNode(ctx, 1.7);
  input.connect(f1);
  f1.connect(f1g);
  f1g.connect(mix);
  const f2 = filterNode(ctx, 'bandpass', vowel[1], 2.1);
  const f2g = gainNode(ctx, 0.75);
  input.connect(f2);
  f2.connect(f2g);
  f2g.connect(mix);
  const body = filterNode(ctx, 'lowpass', 850, 0.5);
  const bodyG = gainNode(ctx, 0.36);
  input.connect(body);
  body.connect(bodyG);
  bodyG.connect(mix);

  const hp = filterNode(ctx, 'highpass', 170, 0.5);
  const lp = filterNode(ctx, 'lowpass', clamp(opts.brightness ?? 1700, 500, 3500), 0.4);
  mix.connect(hp);
  hp.connect(lp);

  const env = gainNode(ctx, 0.0001);
  adsr(env.gain, t, peak, Math.min(attack, Math.max(0.06, durSec)), holdEnd, release);
  lp.connect(env);
  connectOut(v, env, opts.pan ?? 0, opts.rev ?? 0.6);

  // One shared, slow vibrato LFO feeding every voice's detune.
  const vibrato = startOsc(ctx, 'sine', 4.5 + v.rng() * 0.9, t, stopAt, 0);
  const vibratoDepth = gainNode(ctx, 6.5);
  vibrato.connect(vibratoDepth);

  const norm = 1 / Math.sqrt(Math.max(1, notes.length));
  const spread = opts.spread ?? 0.45;
  notes.forEach((note, i) => {
    const midi = noteToMidi(note);
    const f = midiToHz(midi);
    const register = clamp(1.1 - Math.max(0, midi - 58) * 0.016, 0.5, 1.1);
    const pan = notes.length > 1 ? ((i / (notes.length - 1)) * 2 - 1) * spread : 0;
    const ng = gainNode(ctx, norm * 0.5 * register);
    connectPanned(ctx, ng, input, pan);

    const saw = startOsc(ctx, 'sawtooth', f, t, stopAt, -6 + (v.rng() - 0.5) * 3);
    const sawG = gainNode(ctx, 0.34);
    saw.connect(sawG);
    sawG.connect(ng);
    vibratoDepth.connect(saw.detune);

    const tri = startOsc(ctx, 'triangle', f, t, stopAt, 6 + (v.rng() - 0.5) * 3);
    const triG = gainNode(ctx, 0.46);
    tri.connect(triG);
    triG.connect(ng);
    vibratoDepth.connect(tri.detune);
  });
}

/* -------------------------------------------------------------------------- */
/* Spiccato — short bowed string ostinato notes                               */
/* -------------------------------------------------------------------------- */

export interface SpiccatoOpts {
  velocity?: number;
  /** Length of the bowed "bite" in seconds before release. */
  dur?: number;
  cutoff?: number;
  pan?: number;
  rev?: number;
}

/**
 * Short, bow-bitten string note for the battle/boss ostinati: detuned saws +
 * triangle through a closing lowpass, fast attack, quick decay and a tiny
 * release. Reads as spiccato cellos rather than plucked lyre.
 */
export function playSpiccato(v: VoiceBus, t: number, note: string | number, opts: SpiccatoOpts = {}): void {
  const ctx = v.ctx;
  const midi = noteToMidi(note);
  const f = midiToHz(midi);
  const vel = clamp(opts.velocity ?? 0.5, 0, 2.2);
  const dur = clamp(opts.dur ?? 0.16, 0.04, 1.5);
  const holdEnd = t + dur;
  const stopAt = holdEnd + 0.11;
  const register = clamp(1.15 - Math.max(0, midi - 52) * 0.012, 0.6, 1.15);
  const peak = 0.14 * vel * register;
  const cutoff = clamp(opts.cutoff ?? 1750, 300, 4800);

  const hp = filterNode(ctx, 'highpass', Math.max(60, f * 0.5), 0.5);
  const lp = filterNode(ctx, 'lowpass', cutoff, 0.9);
  lp.frequency.setValueAtTime(Math.min(4800, cutoff * 1.2), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(420, cutoff * 0.42), stopAt);

  const env = gainNode(ctx, 0.0001);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(peak, t + 0.016);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak * 0.34), holdEnd);
  env.gain.linearRampToValueAtTime(0.0001, stopAt);
  lp.connect(hp);
  hp.connect(env);
  connectOut(v, env, opts.pan ?? 0, opts.rev ?? 0.26);

  const sawA = startOsc(ctx, 'sawtooth', f, t, stopAt, -6 + (v.rng() - 0.5) * 3);
  sawA.connect(gainNodeInto(ctx, 0.33, lp));
  const sawB = startOsc(ctx, 'sawtooth', f, t, stopAt, 6 + (v.rng() - 0.5) * 3);
  sawB.connect(gainNodeInto(ctx, 0.22, lp));
  const tri = startOsc(ctx, 'triangle', f, t, stopAt, 0);
  tri.connect(gainNodeInto(ctx, 0.4, lp));
}

/* -------------------------------------------------------------------------- */
/* Lead — horn / bowed string                                                 */
/* -------------------------------------------------------------------------- */

export interface LeadOpts {
  velocity?: number;
  shape?: 'horn' | 'string';
  pan?: number;
  rev?: number;
  cutoff?: number;
  attack?: number;
  release?: number;
  vibrato?: number;
}

/**
 * Monophonic sustained lead. `horn` is brassy (saw + triangle + a touch of
 * square, opening lowpass, delayed vibrato); `string` is a softer bowed
 * cello-ish voice with slower attack. Used for the main melodies in battle,
 * boss, campaign, victory and defeat.
 */
export function playLead(v: VoiceBus, t: number, note: string | number, durSec: number, opts: LeadOpts = {}): void {
  const ctx = v.ctx;
  const shape = opts.shape ?? 'horn';
  const midi = noteToMidi(note);
  const f = midiToHz(midi);
  const dur = Math.max(0.08, durSec);
  const attack = opts.attack ?? (shape === 'horn' ? 0.12 : 0.24);
  const release = opts.release ?? (shape === 'horn' ? 0.34 : 0.55);
  const holdEnd = t + dur;
  const stopAt = holdEnd + Math.max(0.05, release) + 0.12;
  const register = clamp(1.12 - Math.max(0, midi - 55) * 0.012, 0.58, 1.12);
  const peak = (opts.velocity ?? 0.65) * (shape === 'horn' ? 0.125 : 0.11) * register;
  const targetCutoff = clamp(
    opts.cutoff ?? (shape === 'horn' ? Math.max(620, Math.min(1350, f * 3.1)) : Math.max(680, Math.min(1550, f * 3.6))),
    240,
    4200,
  );

  const lp = filterNode(ctx, 'lowpass', targetCutoff, shape === 'horn' ? 1.15 : 0.6);
  lp.frequency.setValueAtTime(Math.max(200, targetCutoff * 0.42), t);
  lp.frequency.linearRampToValueAtTime(targetCutoff, t + Math.min(0.36, Math.max(attack, 0.08) + 0.08));
  lp.frequency.setValueAtTime(targetCutoff, Math.max(t + 0.1, holdEnd - release * 0.35));
  lp.frequency.linearRampToValueAtTime(Math.max(180, targetCutoff * 0.48), stopAt);

  const env = gainNode(ctx, 0.0001);
  adsr(env.gain, t, peak, Math.min(attack, dur), holdEnd, release);
  lp.connect(env);
  connectOut(v, env, opts.pan ?? 0, opts.rev ?? 0.38);

  const voices: OscillatorNode[] = [];
  const saw = startOsc(ctx, 'sawtooth', f, t, stopAt, -4 + (v.rng() - 0.5) * 2);
  saw.connect(gainNodeInto(ctx, 0.4, lp));
  voices.push(saw);

  const tri = startOsc(ctx, 'triangle', f, t, stopAt, 5 + (v.rng() - 0.5) * 2);
  tri.connect(gainNodeInto(ctx, 0.42, lp));
  voices.push(tri);

  if (shape === 'horn') {
    const sq = startOsc(ctx, 'square', f, t, stopAt, 0);
    sq.connect(gainNodeInto(ctx, 0.085, lp));
    voices.push(sq);
  } else {
    const oct = startOsc(ctx, 'sawtooth', f * 2, t, stopAt, 3);
    oct.connect(gainNodeInto(ctx, 0.06, lp));
  }

  // Delayed vibrato (eases in after the note has settled).
  const vibrato = startOsc(ctx, 'sine', 4.6 + v.rng() * 0.6, t, stopAt, 0);
  const depth = gainNode(ctx, 0);
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(opts.vibrato ?? (shape === 'horn' ? 5 : 7), t + 0.5);
  vibrato.connect(depth);
  for (const osc of voices) depth.connect(osc.detune);
}

/** Tiny helper: osc -> gain(value) -> dest; returns the gain so callers can chain. */
function gainNodeInto(ctx: AudioContext, value: number, dest: AudioNode): GainNode {
  const g = gainNode(ctx, value);
  g.connect(dest);
  return g;
}

/* -------------------------------------------------------------------------- */
/* Low brass swells — boss score                                              */
/* -------------------------------------------------------------------------- */

export interface BrassSwellOpts {
  velocity?: number;
  attack?: number;
  release?: number;
  cutoff?: number;
  pan?: number;
  rev?: number;
  spread?: number;
}

/** Low, dark brass section swell: detuned saw/triangle/square voices with an opening filter. */
export function playBrassSwell(
  v: VoiceBus,
  t: number,
  notes: Array<string | number>,
  durSec: number,
  opts: BrassSwellOpts = {},
): void {
  if (notes.length === 0) return;
  const ctx = v.ctx;
  const attack = opts.attack ?? 0.32;
  const release = opts.release ?? 0.75;
  const holdEnd = t + Math.max(0.08, durSec);
  const stopAt = holdEnd + Math.max(0.05, release) + 0.15;
  const cutoff = clamp(opts.cutoff ?? 560, 180, 2200);
  const peak = 0.2 * (opts.velocity ?? 0.55);

  const lp = filterNode(ctx, 'lowpass', cutoff, 1.05);
  lp.frequency.setValueAtTime(Math.max(130, cutoff * 0.32), t);
  lp.frequency.linearRampToValueAtTime(cutoff, t + Math.min(0.55, attack + 0.12));
  lp.frequency.setValueAtTime(cutoff, Math.max(t + 0.2, holdEnd - release * 0.4));
  lp.frequency.linearRampToValueAtTime(Math.max(120, cutoff * 0.4), stopAt);

  const env = gainNode(ctx, 0.0001);
  adsr(env.gain, t, peak, Math.min(attack, Math.max(0.06, durSec)), holdEnd, release);
  lp.connect(env);
  connectOut(v, env, opts.pan ?? 0, opts.rev ?? 0.3);

  const norm = 1 / Math.sqrt(Math.max(1, notes.length));
  const spread = opts.spread ?? 0.25;
  notes.forEach((note, i) => {
    const midi = noteToMidi(note);
    const f = midiToHz(midi);
    const register = clamp(1.12 - Math.max(0, midi - 40) * 0.012, 0.55, 1.12);
    const pan = notes.length > 1 ? ((i / (notes.length - 1)) * 2 - 1) * spread : 0;
    const ng = gainNode(ctx, norm * register);
    connectPanned(ctx, ng, lp, pan);

    const saw = startOsc(ctx, 'sawtooth', f, t, stopAt, -7);
    saw.connect(gainNodeInto(ctx, 0.5, ng));
    const saw2 = startOsc(ctx, 'sawtooth', f, t, stopAt, 8);
    saw2.connect(gainNodeInto(ctx, 0.3, ng));
    const tri = startOsc(ctx, 'triangle', f, t, stopAt, 0);
    tri.connect(gainNodeInto(ctx, 0.4, ng));

    const lfo = startOsc(ctx, 'sine', 4.2 + i * 0.13, t, stopAt, 0);
    const lfoDepth = gainNode(ctx, 0);
    lfoDepth.gain.setValueAtTime(0, t);
    lfoDepth.gain.linearRampToValueAtTime(4.5, t + 0.9);
    lfo.connect(lfoDepth);
    lfoDepth.connect(saw.detune);
    lfoDepth.connect(saw2.detune);
  });
}

/* -------------------------------------------------------------------------- */
/* Bass                                                                       */
/* -------------------------------------------------------------------------- */

export interface BassOpts {
  velocity?: number;
  shape?: 'pulse' | 'sustain';
  attack?: number;
  release?: number;
  rev?: number;
  cutoff?: number;
}

/** Sine/triangle bass with a little harmonic content so small speakers hear it. */
export function playBass(v: VoiceBus, t: number, note: string | number, durSec: number, opts: BassOpts = {}): void {
  const ctx = v.ctx;
  const shape = opts.shape ?? 'pulse';
  const midi = noteToMidi(note);
  const f = midiToHz(midi);
  const dur = Math.max(0.05, durSec);
  const attack = opts.attack ?? (shape === 'pulse' ? 0.02 : 0.24);
  const release = opts.release ?? (shape === 'pulse' ? 0.14 : 0.9);
  const holdEnd = t + dur;
  const stopAt = holdEnd + Math.max(0.03, release) + 0.08;
  const register = clamp(1.1 - Math.max(0, midi - 40) * 0.008, 0.62, 1.1);
  const peak = (opts.velocity ?? 0.7) * (shape === 'pulse' ? 0.25 : 0.19) * register;

  const lp = filterNode(ctx, 'lowpass', clamp(opts.cutoff ?? (shape === 'pulse' ? 440 : 300), 120, 1600), 0.7);
  const env = gainNode(ctx, 0.0001);
  if (shape === 'pulse') {
    percEnvelope(env.gain, t, peak, Math.min(attack, dur * 0.5), dur + release);
  } else {
    adsr(env.gain, t, peak, Math.min(attack, dur), holdEnd, release);
  }
  lp.connect(env);
  connectOut(v, env, 0, opts.rev ?? 0.07);

  const partials: Array<[number, OscillatorType, number]> = [
    [1, 'sine', 0.88],
    [1, 'triangle', 0.4],
    [2, 'sine', 0.18],
    [3, 'triangle', 0.055],
  ];
  for (const [ratio, type, amp] of partials) {
    const osc = startOsc(ctx, type, f * ratio, t, stopAt, 0);
    osc.connect(gainNodeInto(ctx, amp, lp));
  }
}

/* -------------------------------------------------------------------------- */
/* Drums                                                                      */
/* -------------------------------------------------------------------------- */

export type DrumKind = 'kick' | 'deep' | 'frame' | 'tom' | 'rim' | 'shaker' | 'crash';

export interface DrumOpts {
  velocity?: number;
  pan?: number;
  rev?: number;
}

/** Membrane / frame drums built from pitch-dropping sines plus filtered noise transients. */
export function playDrum(v: VoiceBus, t: number, kind: DrumKind, opts: DrumOpts = {}): void {
  const ctx = v.ctx;
  const vel = clamp(opts.velocity ?? 0.6, 0, 2.5);
  if (vel <= 0.0005) return;
  const pan = opts.pan ?? 0;
  const rev = opts.rev ?? 0.12;

  const thump = (
    f0: number,
    f1: number,
    dropTime: number,
    peak: number,
    decay: number,
  ): void => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dropTime);
    const env = gainNode(ctx, 0.0001);
    const end = percEnvelope(env.gain, t, peak, 0.004, decay);
    osc.connect(env);
    connectOut(v, env, pan, rev);
    osc.start(t);
    osc.stop(end + 0.05);
  };

  switch (kind) {
    case 'kick': {
      thump(138, 46, 0.11, 0.3 * vel, 0.42);
      const n = startNoise(v, t, 0.035);
      const f = filterNode(ctx, 'bandpass', 850, 0.9);
      const g = gainNode(ctx, 0.0001);
      percEnvelope(g.gain, t, 0.045 * vel, 0.002, 0.035);
      n.connect(f);
      f.connect(g);
      connectOut(v, g, pan, rev * 0.6);
      break;
    }
    case 'deep': {
      thump(96, 47, 0.16, 0.27 * vel, 1.0);
      // A soft second harmonic (fifth above) reads as a timpani/war drum.
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(144, t);
      osc.frequency.exponentialRampToValueAtTime(70, t + 0.16);
      const env = gainNode(ctx, 0.0001);
      percEnvelope(env.gain, t, 0.07 * vel, 0.006, 0.7);
      osc.connect(env);
      connectOut(v, env, pan, rev);
      osc.start(t);
      osc.stop(t + 0.85);
      break;
    }
    case 'frame': {
      thump(196, 96, 0.075, 0.145 * vel, 0.24);
      const n = startNoise(v, t, 0.075);
      const f = filterNode(ctx, 'bandpass', 620, 1.1);
      const g = gainNode(ctx, 0.0001);
      percEnvelope(g.gain, t, 0.05 * vel, 0.003, 0.07);
      n.connect(f);
      f.connect(g);
      connectOut(v, g, pan, rev);
      break;
    }
    case 'tom': {
      thump(132, 63, 0.12, 0.21 * vel, 0.34);
      const n = startNoise(v, t, 0.05);
      const f = filterNode(ctx, 'lowpass', 520, 0.7);
      const g = gainNode(ctx, 0.0001);
      percEnvelope(g.gain, t, 0.04 * vel, 0.003, 0.05);
      n.connect(f);
      f.connect(g);
      connectOut(v, g, pan, rev);
      break;
    }
    case 'rim': {
      const n = startNoise(v, t, 0.045);
      const f = filterNode(ctx, 'bandpass', 1750, 2.4);
      const g = gainNode(ctx, 0.0001);
      percEnvelope(g.gain, t, 0.05 * vel, 0.001, 0.04);
      n.connect(f);
      f.connect(g);
      connectOut(v, g, pan, rev);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(820, t);
      const og = gainNode(ctx, 0.0001);
      percEnvelope(og.gain, t, 0.022 * vel, 0.001, 0.025);
      osc.connect(og);
      connectOut(v, og, pan, rev * 0.5);
      osc.start(t);
      osc.stop(t + 0.05);
      break;
    }
    case 'shaker': {
      const n = startNoise(v, t, 0.06);
      const f = filterNode(ctx, 'highpass', 4200, 0.6);
      const g = gainNode(ctx, 0.0001);
      percEnvelope(g.gain, t, 0.016 * vel, 0.006, 0.055);
      n.connect(f);
      f.connect(g);
      connectOut(v, g, pan, rev);
      break;
    }
    case 'crash': {
      const n = startNoise(v, t, 1.7);
      const hp = filterNode(ctx, 'highpass', 1300, 0.5);
      const lp = filterNode(ctx, 'lowpass', 5200, 0.5);
      const g = gainNode(ctx, 0.0001);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.058 * vel, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
      n.connect(hp);
      hp.connect(lp);
      lp.connect(g);
      connectOut(v, g, pan, Math.max(rev, 0.28));
      break;
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Noise sweeps (risers, whooshes, impacts)                                   */
/* -------------------------------------------------------------------------- */

export interface NoiseOpts {
  duration?: number;
  attack?: number;
  peak?: number;
  filterType?: BiquadFilterType;
  freq?: number;
  freqEnd?: number;
  q?: number;
  pan?: number;
  rev?: number;
}

/** Filtered white-noise gesture with a linear attack and exponential tail. */
export function playNoise(v: VoiceBus, t: number, opts: NoiseOpts = {}): void {
  const ctx = v.ctx;
  const duration = clamp(opts.duration ?? 0.25, 0.02, 4);
  const attack = clamp(opts.attack ?? 0.005, 0.001, duration * 0.98);
  const peak = opts.peak ?? 0.08;
  const src = startNoise(v, t, duration + 0.05);
  const f = filterNode(ctx, opts.filterType ?? 'bandpass', opts.freq ?? 1200, opts.q ?? 0.9);
  if (opts.freqEnd && opts.freqEnd > 0) {
    f.frequency.setValueAtTime(Math.max(30, opts.freq ?? 1200), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), t + duration);
  }
  const env = gainNode(ctx, 0.0001);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  src.connect(f);
  f.connect(env);
  connectOut(v, env, opts.pan ?? 0, opts.rev ?? 0.2);
}

/* -------------------------------------------------------------------------- */
/* Wind bed                                                                   */
/* -------------------------------------------------------------------------- */

export interface WindOpts {
  level?: number;
  cutoff?: number;
  fadeIn?: number;
}

export interface WindHandle {
  /** Fade the wind out and stop its sources. Safe to call more than once. */
  stop(when?: number): void;
}

/** Continuous, slowly gusting wind bed for a music session. */
export function startWind(v: VoiceBus, t: number, opts: WindOpts = {}): WindHandle {
  const ctx = v.ctx;
  const level = clamp(opts.level ?? 0.03, 0, 0.5);
  const cutoff = clamp(opts.cutoff ?? 520, 120, 2000);
  const fadeIn = Math.max(0.2, opts.fadeIn ?? 2.6);

  const src = ctx.createBufferSource();
  src.buffer = v.buffers.wind;
  src.loop = true;

  const bp = filterNode(ctx, 'bandpass', cutoff, 0.55);
  const lp = filterNode(ctx, 'lowpass', Math.min(2600, cutoff * 3.2), 0.4);
  const env = gainNode(ctx, 0.0001);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(level, t + fadeIn);

  src.connect(bp);
  bp.connect(lp);
  lp.connect(env);
  env.connect(v.out);
  const send = gainNode(ctx, 0.35);
  env.connect(send);
  send.connect(v.rev);

  // Slow gust movement on both filter centre and level.
  const lfoFilter = startOsc(ctx, 'sine', 0.065 + v.rng() * 0.04, t, t + 3000, 0);
  const lfoFilterDepth = gainNode(ctx, cutoff * 0.32);
  lfoFilter.connect(lfoFilterDepth);
  lfoFilterDepth.connect(bp.frequency);

  const lfoAmp = startOsc(ctx, 'sine', 0.11 + v.rng() * 0.05, t, t + 3000, 0);
  const lfoAmpDepth = gainNode(ctx, level * 0.32);
  lfoAmp.connect(lfoAmpDepth);
  lfoAmpDepth.connect(env.gain);

  src.start(t, v.rng() * Math.max(0.1, v.buffers.wind.duration - 0.2));

  let stopped = false;
  return {
    stop(when?: number): void {
      if (stopped) return;
      stopped = true;
      try {
        const at = Math.max(when ?? ctx.currentTime, ctx.currentTime);
        const end = at + 1.5;
        env.gain.cancelScheduledValues(at);
        const current = Math.max(0.0001, env.gain.value);
        env.gain.setValueAtTime(current, at);
        env.gain.linearRampToValueAtTime(0.0001, end);
        src.stop(end + 0.05);
        lfoFilter.stop(end + 0.05);
        lfoAmp.stop(end + 0.05);
      } catch {
        // Source may already have ended; ignore.
      }
    },
  };
}

/** Convenience export for callers that want TAU without importing dsp. */
export { TAU };
