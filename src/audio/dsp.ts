/**
 * Frostfall — low-level DSP helpers shared by the music and SFX voices.
 * Pure WebAudio: every buffer (noise, wind, reverb impulse) is generated here
 * at runtime; the game ships with no audio assets.
 */

export const TAU = Math.PI * 2;

export function clamp(value: number, lo: number, hi: number): number {
  return value < lo ? lo : value > hi ? hi : value;
}

export function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * Coerce an untrusted volume value into 0..1. Returns null for non-finite /
 * non-number input so the engine can ignore a bad setter call instead of
 * clobbering the current level. Out-of-range numbers are clamped.
 */
export function coerceUnitVolume(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return clamp01(value);
}

export function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
  return Date.now();
}

/* -------------------------------------------------------------------------- */
/* Pitch helpers                                                              */
/* -------------------------------------------------------------------------- */

const NOTE_SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NOTE_PATTERN = /^([A-Ga-g])([#b]?)(-?\d+)$/;

/**
 * Convert scientific pitch notation ('A4', 'F#3', 'Bb2') or a raw MIDI number
 * into a MIDI note number. Unknown strings fall back to middle C (60).
 */
export function noteToMidi(note: string | number): number {
  if (typeof note === 'number') return Number.isFinite(note) ? note : 60;
  const match = NOTE_PATTERN.exec(note.trim());
  if (!match) return 60;
  const base = NOTE_SEMITONES[match[1].toUpperCase()] ?? 0;
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
  return base + accidental + (Number(match[3]) + 1) * 12;
}

/** Equal-tempered frequency for a MIDI note (A4 = 440 Hz). */
export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Frequency of a note name or MIDI number. */
export function noteToHz(note: string | number): number {
  return midiToHz(noteToMidi(note));
}

/** Ratio for a semitone offset (used for per-enemy pitch colour). */
export function semitoneRatio(semitones: number): number {
  return Math.pow(2, semitones / 12);
}

/* -------------------------------------------------------------------------- */
/* Deterministic PRNG                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Small deterministic PRNG (mulberry32). Audio humanisation uses this so the
 * engine is reproducible in tests and no `Math.random()` is needed.
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* -------------------------------------------------------------------------- */
/* Context discovery                                                          */
/* -------------------------------------------------------------------------- */

type AudioContextConstructor = new (contextOptions?: AudioContextOptions) => AudioContext;

/**
 * Find the platform AudioContext constructor without touching `window`
 * directly. Returns null in Node, jsdom, or any browser without WebAudio.
 */
export function getAudioContextCtor(): AudioContextConstructor | null {
  try {
    const scope = globalThis as unknown as {
      AudioContext?: AudioContextConstructor;
      webkitAudioContext?: AudioContextConstructor;
    };
    const ctor = scope.AudioContext ?? scope.webkitAudioContext;
    return typeof ctor === 'function' ? ctor : null;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Generated buffers                                                          */
/* -------------------------------------------------------------------------- */

/** Fill a mono buffer with white noise in [-1, 1]. */
export function createWhiteNoiseBuffer(ctx: BaseAudioContext, seconds = 2): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Fill a mono buffer with pink-ish noise using Paul Kellet's economy filter. */
export function createPinkNoiseBuffer(ctx: BaseAudioContext, seconds = 4): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  return buffer;
}

/**
 * Stereo pink-noise wind bed with a crossfaded loop seam so the looping buffer
 * source never clicks. Kept dark: wind should sit behind the music.
 */
export function createWindBuffer(ctx: BaseAudioContext, seconds = 7): AudioBuffer {
  const sr = ctx.sampleRate;
  const loopLength = Math.max(1, Math.floor(sr * seconds));
  const fade = Math.max(1, Math.floor(sr * 0.6));
  const total = loopLength + fade;
  const buffer = ctx.createBuffer(2, loopLength, sr);
  for (let channel = 0; channel < 2; channel++) {
    const raw = new Float32Array(total);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    let slow = 0;
    for (let i = 0; i < total; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      // A second, much slower lowpass adds the "breathing" gust movement.
      slow += 0.012 * (pink - slow);
      raw[i] = pink * 0.35 + slow * 2.2;
    }
    const out = buffer.getChannelData(channel);
    for (let i = 0; i < loopLength - fade; i++) out[i] = raw[i];
    for (let i = loopLength - fade; i < loopLength; i++) {
      const t = (i - (loopLength - fade)) / fade;
      out[i] = raw[i] * (1 - t) + raw[i - (loopLength - fade)] * t;
    }
  }
  return buffer;
}

/**
 * Procedural stereo reverb impulse: dark, moderately long hall tail built from
 * filtered noise with a few early reflections. ConvolverNode normalises it.
 */
export function createReverbImpulse(ctx: BaseAudioContext, seconds = 2.9, decay = 2.5): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sr * seconds));
  const buffer = ctx.createBuffer(2, length, sr);
  const reflections: Array<[number, number]> = [
    [13, 0.36],
    [23, 0.28],
    [37, 0.22],
    [53, 0.17],
    [71, 0.12],
  ];
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let lp = 0;
    let lp2 = 0;
    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const raw = Math.random() * 2 - 1;
      // Two cascaded one-poles darken the tail; early part is a little brighter.
      const smoothing = 0.24 - 0.1 * Math.min(1, t / seconds);
      lp += smoothing * (raw - lp);
      lp2 += smoothing * (lp - lp2);
      const envelope = Math.exp(-decay * t) * Math.min(1, t / 0.012);
      data[i] = (lp * 0.55 + lp2 * 0.75) * envelope;
    }
    for (const [ms, gain] of reflections) {
      const index = Math.floor((sr * ms) / 1000) + (channel === 1 ? 7 : 0);
      if (index < length) data[index] += gain * (channel === 1 ? 0.82 : 1);
    }
  }
  return buffer;
}

/** Soft-clip transfer curve used by the master safety WaveshaperNode. */
export function createSoftClipCurve(drive = 0.9, length = 2049): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(length) as Float32Array<ArrayBuffer>;
  const denom = Math.tanh(drive);
  for (let i = 0; i < length; i++) {
    const x = (i / (length - 1)) * 2 - 1;
    curve[i] = Math.tanh(drive * x) / denom;
  }
  return curve;
}
