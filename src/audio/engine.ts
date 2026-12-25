/**
 * Frostfall — AudioEngine implementation.
 *
 * Owns the AudioContext and master graph:
 *
 *   music sessions ─┐
 *                   ├─ musicBus ─┐
 *   SFX voices ─────┼─ sfxBus ────┼─ master ─ highpass(28 Hz) ─ compressor ─ soft-clip ─ analyser ─ destination
 *                   └─ sends ─ reverb in ─ HP/LP ─ convolver ─ return ─┘
 *
 * The engine is a graceful no-op when WebAudio is unavailable or before the
 * first user gesture unlocks it. Every public method is defensive: audio must
 * never break gameplay.
 */

import type { GameEvent } from '../game/types';
import {
  AUDIO_DEFAULTS,
  resolveSfxName,
  type AudioDiagnostics,
  type AudioEngine,
  type CanonicalSfxName,
  type MusicMode,
  type OutputLevel,
  type SfxCue,
  type SfxName,
} from './types';
import {
  clamp,
  coerceUnitVolume,
  createReverbImpulse,
  createSoftClipCurve,
  createWhiteNoiseBuffer,
  createWindBuffer,
  getAudioContextCtor,
  mulberry32,
  nowMs,
} from './dsp';
import { makeVoiceBus, type SharedBuffers, type VoiceBus } from './synth';
import { MusicSession, crossfadeOutSeconds, isMusicMode } from './music';
import { MAX_CONCURRENT_SFX, SfxThrottle, mapGameEvent, sfxPriority } from './events';
import { playSfxVoice } from './sfx';

/* -------------------------------------------------------------------------- */
/* Mix constants                                                              */
/* -------------------------------------------------------------------------- */

/** Master gain when unmuted (before the compressor). */
const MASTER_LEVEL = 0.9;
/** Music bus scale (multiplied by the user's 0..1 music volume). */
const MUSIC_BUS_LEVEL = 0.85;
/** SFX bus scale (multiplied by the user's 0..1 SFX volume). */
const SFX_BUS_LEVEL = 0.95;
/** Reverb send level for SFX (music has per-voice sends). */
const SFX_REVERB_SEND = 0.4;
/** Music-hall reverb return level (into the music bus). */
const REVERB_RETURN = 0.75;
/** SFX-hall reverb return level (into the SFX bus). */
const SFX_REVERB_RETURN = 0.62;
/** SFX hall impulse: shorter than the music hall so combat stays articulate. */
const SFX_REVERB_SECONDS = 2.0;
const SFX_REVERB_DECAY = 3.0;
/** Master compander — modest, slow enough not to pump. */
const COMPRESSOR = { threshold: -13, knee: 18, ratio: 4, attack: 0.008, release: 0.32 } as const;
/** No voice beyond this many over the combat cap is allowed at all (safety). */
const HARD_VOICE_CAP = MAX_CONCURRENT_SFX + 16;

/* -------------------------------------------------------------------------- */
/* Engine                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * WebAudio engine for Frostfall. Use the exported `audio` singleton from
 * `src/audio/index.ts`; the class is exported for tests/advanced usage only.
 */
export class AudioEngineImpl implements AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private sfxSend: GainNode | null = null;
  private reverbIn: GainNode | null = null;
  private sfxReverbIn: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private buffers: SharedBuffers | null = null;
  private levelArray: Float32Array<ArrayBuffer> | null = null;
  private onStateChange: (() => void) | null = null;

  private session: MusicSession | null = null;
  private readonly sessions = new Set<MusicSession>();
  private desiredMode: MusicMode | null = null;

  private musicVolume: number = AUDIO_DEFAULTS.musicVolume;
  private sfxVolume: number = AUDIO_DEFAULTS.sfxVolume;
  private muted: boolean = AUDIO_DEFAULTS.muted;

  private readonly throttle = new SfxThrottle();
  private sfxRng = mulberry32(0xf205fa11);
  private activeSfxVoices = 0;
  private sfxPlayed = 0;
  private sfxThrottled = 0;
  private sfxDropped = 0;

  private readonly delayedTimers = new Set<ReturnType<typeof setTimeout>>();
  private readonly voiceTimers = new Set<ReturnType<typeof setTimeout>>();

  /* ---------------------------- Public API ---------------------------- */

  /**
   * Create/resume the AudioContext. Call from a user gesture as early as
   * possible; safe to call repeatedly and never throws. If `playMusic` was
   * requested before the first gesture, the pending mode starts here.
   */
  async unlock(): Promise<void> {
    try {
      // Recover from a context that was closed outside our control: a full
      // dispose clears sessions/timers (keeping desiredMode + volume prefs).
      if (this.ctx && this.ctx.state === 'closed') this.dispose();
      if (!this.ctx && !this.initContext()) return;

      const ctx = this.ctx;
      if (!ctx) return;
      if (ctx.state !== 'running') {
        const resuming = ctx.resume();
        if (resuming && typeof resuming.then === 'function') await resuming;
      }
      if (this.ctx === ctx && ctx.state === 'running') this.flushPendingMusic();
    } catch {
      // Autoplay policy, no audio device, closed context — audio is optional.
    }
  }

  /**
   * Crossfade to a music mode. Before unlock the request is remembered and
   * starts on the first successful unlock. Repeating the sounding mode is a
   * no-op.
   */
  playMusic(mode: MusicMode): void {
    try {
      if (!isMusicMode(mode)) return;
      this.desiredMode = mode;
      if (!this.ctx) return;
      if (this.session && this.session.mode === mode && !this.session.isStopping) return;
      this.startSession(mode);
    } catch {
      // Audio is optional.
    }
  }

  /** Fade out and stop the current music; cancels a pending pre-unlock request too. */
  stopMusic(): void {
    try {
      this.desiredMode = null;
      const current = this.session;
      this.session = null;
      if (current) {
        current.beginStop(Math.min(1.0, current.def.fadeOut));
      }
    } catch {
      // Audio is optional.
    }
  }

  /** Set the music bus level, clamped to 0..1. Non-finite input is ignored. */
  setMusicVolume(volume: number): void {
    const value = coerceUnitVolume(volume);
    if (value === null) return;
    this.musicVolume = value;
    this.applyGains();
  }

  /** Set the SFX bus level, clamped to 0..1. Non-finite input is ignored. */
  setSfxVolume(volume: number): void {
    const value = coerceUnitVolume(volume);
    if (value === null) return;
    this.sfxVolume = value;
    this.applyGains();
  }

  /** Mute/unmute the whole master bus. Music keeps its place while muted. */
  setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.applyGains();
  }

  /**
   * Map a drained batch of engine events to throttled, pitch-varied SFX.
   * Music mode changes stay the app's responsibility (`playMusic`), which
   * keeps phase logic explicit. Safe to call every frame, before unlock, and
   * with an empty / malformed array.
   */
  handleGameEvents(events: GameEvent[]): void {
    if (!this.ctx || !Array.isArray(events) || events.length === 0) return;
    try {
      for (const event of events) {
        let cues: SfxCue[];
        try {
          cues = mapGameEvent(event);
        } catch {
          continue;
        }
        for (const cue of cues) {
          if (!cue || !cue.name) continue;
          const gain = Number.isFinite(cue.gain) ? (cue.gain as number) : 1;
          const pitch = Number.isFinite(cue.pitch) ? (cue.pitch as number) : 1;
          const delay = Number.isFinite(cue.delayMs) ? Math.max(0, cue.delayMs as number) : 0;
          if (delay > 0) this.scheduleDelayedCue(cue.name, gain, pitch, delay);
          else this.fireCue(cue.name, gain, pitch);
        }
      }
    } catch {
      // A malformed event batch must never break the game loop.
    }
  }

  /**
   * Play a one-shot UI or combat sound. Accepts canonical names and the
   * friendly aliases in SFX_ALIASES. Throttled with the same limits as event
   * cues; a no-op before unlock or if the name is unknown.
   */
  playSfx(name: SfxName): void {
    if (!this.ctx) return;
    const canonical = resolveSfxName(name as string);
    if (!canonical) return;
    this.fireCue(canonical, 1, 1);
  }

  /**
   * Stop all sound and close the AudioContext. Safe to call repeatedly; volume
   * / mute preferences and the last requested music mode are kept, so a later
   * `unlock()` (or `playMusic` + `unlock`) revives audio cleanly.
   */
  dispose(): void {
    try {
      const live = Array.from(this.sessions);
      this.sessions.clear();
      this.session = null;
      for (const session of live) {
        try {
          session.dispose();
        } catch {
          // ignore
        }
      }
      for (const timer of this.delayedTimers) clearTimeout(timer);
      this.delayedTimers.clear();
      for (const timer of this.voiceTimers) clearTimeout(timer);
      this.voiceTimers.clear();
      this.activeSfxVoices = 0;
      this.throttle.reset();
      this.teardown();
    } catch {
      // Audio is optional.
    }
  }

  /* ------------------------ Optional diagnostics ---------------------- */

  isUnlocked(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  getMusicMode(): MusicMode | null {
    return this.session && !this.session.isStopping ? this.session.mode : null;
  }

  /** Peak / RMS of the final master output (after soft-clip), 0..1. */
  getOutputLevel(): OutputLevel {
    const analyser = this.analyser;
    if (!analyser) return { peak: 0, rms: 0 };
    try {
      if (!this.levelArray || this.levelArray.length !== analyser.fftSize) {
        this.levelArray = new Float32Array(analyser.fftSize) as Float32Array<ArrayBuffer>;
      }
      analyser.getFloatTimeDomainData(this.levelArray);
      let peak = 0;
      let sumSquares = 0;
      for (let i = 0; i < this.levelArray.length; i++) {
        const sample = this.levelArray[i];
        const abs = sample < 0 ? -sample : sample;
        if (abs > peak) peak = abs;
        sumSquares += sample * sample;
      }
      return { peak: Math.min(1.5, peak), rms: Math.sqrt(sumSquares / this.levelArray.length) };
    } catch {
      return { peak: 0, rms: 0 };
    }
  }

  getDiagnostics(): AudioDiagnostics {
    let contextState: AudioContextState | 'none' = 'none';
    try {
      if (this.ctx) contextState = this.ctx.state;
    } catch {
      contextState = 'none';
    }
    return {
      contextState,
      unlocked: this.isUnlocked(),
      musicMode: this.session?.mode ?? null,
      desiredMusicMode: this.desiredMode,
      musicVolume: this.musicVolume,
      sfxVolume: this.sfxVolume,
      muted: this.muted,
      activeSfxVoices: this.activeSfxVoices,
      sfxPlayed: this.sfxPlayed,
      sfxThrottled: this.sfxThrottled,
      sfxDropped: this.sfxDropped,
    };
  }

  /* ----------------------------- Internals ---------------------------- */

  private initContext(): boolean {
    if (this.ctx) return true;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return false;
    try {
      const ctx = new Ctor({ latencyHint: 'interactive' });
      this.buildGraph(ctx);
      this.ctx = ctx;
      this.onStateChange = () => {
        try {
          if (this.ctx === ctx && ctx.state === 'running') this.flushPendingMusic();
        } catch {
          // ignore
        }
      };
      try {
        ctx.addEventListener('statechange', this.onStateChange);
      } catch {
        // Older implementations may not support addEventListener here.
      }
      return true;
    } catch {
      // Partial graph creation failed: reset so a later unlock can retry.
      this.teardown();
      return false;
    }
  }

  /** Build the master chain, reverb, buses and shared generated buffers. */
  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : MASTER_LEVEL;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 28;
    hp.Q.value = 0.5;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = COMPRESSOR.threshold;
    comp.knee.value = COMPRESSOR.knee;
    comp.ratio.value = COMPRESSOR.ratio;
    comp.attack.value = COMPRESSOR.attack;
    comp.release.value = COMPRESSOR.release;

    const shaper = ctx.createWaveShaper();
    shaper.curve = createSoftClipCurve(0.85);
    shaper.oversample = '2x';

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0;

    // Master chain: master -> HP -> compressor -> soft clip -> analyser -> destination.
    master.connect(hp);
    hp.connect(comp);
    comp.connect(shaper);
    shaper.connect(analyser);
    analyser.connect(ctx.destination);

    const musicBus = ctx.createGain();
    musicBus.gain.value = MUSIC_BUS_LEVEL * this.musicVolume;
    musicBus.connect(master);

    const sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_BUS_LEVEL * this.sfxVolume;
    sfxBus.connect(master);

    // Two reverb halls (generated impulses): the music hall returns into the
    // music bus and the SFX hall returns into the SFX bus. That way both
    // volume controls and matte the wet signal exactly like the dry signal,
    // and mute still works at the master.
    const buildHall = (
      impulseSeconds: number,
      impulseDecay: number,
      highpassHz: number,
      lowpassHz: number,
      returnLevel: number,
      destination: AudioNode,
    ): GainNode => {
      const input = ctx.createGain();
      input.gain.value = 1;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = highpassHz;
      hp.Q.value = 0.5;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = lowpassHz;
      lp.Q.value = 0.5;
      const convolver = ctx.createConvolver();
      convolver.normalize = true;
      convolver.buffer = createReverbImpulse(ctx, impulseSeconds, impulseDecay);
      const ret = ctx.createGain();
      ret.gain.value = returnLevel;
      input.connect(hp);
      hp.connect(lp);
      lp.connect(convolver);
      convolver.connect(ret);
      ret.connect(destination);
      return input;
    };

    // Music hall: darker, long northern-hall tail (session sends feed this).
    const reverbIn = buildHall(2.9, 2.5, 180, 3600, REVERB_RETURN, musicBus);
    // SFX hall: a little shorter and brighter so combat reads with presence.
    const sfxReverbIn = buildHall(SFX_REVERB_SECONDS, SFX_REVERB_DECAY, 220, 4200, SFX_REVERB_RETURN, sfxBus);

    const sfxSend = ctx.createGain();
    sfxSend.gain.value = SFX_REVERB_SEND;
    sfxSend.connect(sfxReverbIn);

    // Shared generated noise buffers (no external assets).
    const buffers: SharedBuffers = {
      white: createWhiteNoiseBuffer(ctx, 2),
      wind: createWindBuffer(ctx, 7),
    };

    this.master = master;
    this.musicBus = musicBus;
    this.sfxBus = sfxBus;
    this.sfxSend = sfxSend;
    this.reverbIn = reverbIn;
    this.sfxReverbIn = sfxReverbIn;
    this.analyser = analyser;
    this.buffers = buffers;
    this.levelArray = null;
  }

  /** Remove the graph for a context that was closed (does not close it). */
  private teardown(): void {
    const ctx = this.ctx;
    const listener = this.onStateChange;
    if (ctx && listener) {
      try {
        ctx.removeEventListener('statechange', listener);
      } catch {
        // ignore
      }
    }
    this.onStateChange = null;
    try {
      if (ctx && ctx.state !== 'closed') {
        const closing = ctx.close();
        if (closing && typeof closing.catch === 'function') closing.catch(() => undefined);
      }
    } catch {
      // ignore
    }
    for (const node of [this.master, this.musicBus, this.sfxBus, this.sfxSend, this.reverbIn, this.sfxReverbIn, this.analyser]) {
      try {
        (node as AudioNode | null)?.disconnect();
      } catch {
        // ignore
      }
    }
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.sfxSend = null;
    this.reverbIn = null;
    this.sfxReverbIn = null;
    this.analyser = null;
    this.buffers = null;
    this.levelArray = null;
  }

  /** Smoothly apply the stored music / SFX / mute levels to the live graph. */
  private applyGains(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const ramp = (node: GainNode | null, value: number, tau: number): void => {
      if (!node) return;
      try {
        node.gain.cancelScheduledValues(now);
        node.gain.setTargetAtTime(value, now, tau);
      } catch {
        try {
          node.gain.value = value;
        } catch {
          // ignore
        }
      }
    };
    ramp(this.master, this.muted ? 0 : MASTER_LEVEL, 0.025);
    ramp(this.musicBus, MUSIC_BUS_LEVEL * this.musicVolume, 0.05);
    ramp(this.sfxBus, SFX_BUS_LEVEL * this.sfxVolume, 0.04);
  }

  /** Start `mode` as the sounding session, crossfading the previous one out. */
  private startSession(mode: MusicMode): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.reverbIn || !this.buffers) return;

    const previous = this.session;
    this.session = null;
    if (previous) {
      try {
        previous.beginStop(crossfadeOutSeconds(previous.mode, mode));
      } catch {
        previous.dispose();
      }
    }

    const session = new MusicSession({
      mode,
      ctx,
      destination: this.musicBus,
      reverbInput: this.reverbIn,
      buffers: this.buffers,
      onEnded: (ended) => {
        this.sessions.delete(ended);
        if (this.session === ended) this.session = null;
      },
    });
    this.sessions.add(session);
    this.session = session;
    try {
      session.start();
    } catch {
      session.dispose();
      if (this.session === session) this.session = null;
    }
  }

  /** Start the most recently requested mode once the context is running. */
  private flushPendingMusic(): void {
    const desired = this.desiredMode;
    const ctx = this.ctx;
    if (!desired || !ctx || ctx.state !== 'running') return;
    if (this.session && this.session.mode === desired && !this.session.isStopping) return;
    this.startSession(desired);
  }

  /** Queue a delayed cue (e.g. mortar impact, frost chill layer) and track its timer. */
  private scheduleDelayedCue(name: CanonicalSfxName, gain: number, pitch: number, delayMs: number): void {
    const timer = setTimeout(() => {
      this.delayedTimers.delete(timer);
      this.fireCue(name, gain, pitch);
    }, Math.max(1, delayMs));
    this.delayedTimers.add(timer);
  }

  /**
   * Central SFX gate: throttle -> concurrency guard -> humanised gain/pitch ->
   * voice. Counts played / throttled / dropped for diagnostics.
   */
  private fireCue(name: CanonicalSfxName, gainMul = 1, pitchMul = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.sfxSend || !this.buffers) return;

    const priority = sfxPriority(name);
    const now = nowMs();
    const verdict = this.throttle.tryAcquire(name, now, priority);
    if (!verdict.allowed) {
      this.sfxThrottled++;
      return;
    }

    // Concurrency guard: combat chatter respects the soft cap; nothing may
    // exceed the hard cap. UI / critical cues come first in line.
    if (priority === 'combat' && this.activeSfxVoices >= MAX_CONCURRENT_SFX) {
      this.sfxDropped++;
      return;
    }
    if (this.activeSfxVoices >= HARD_VOICE_CAP) {
      this.sfxDropped++;
      return;
    }

    // Humanise: small pitch and level variation so repeated shots/deaths do
    // not machine-gun. UI cues stay exact (deliberate, crisp).
    let gain = gainMul;
    let pitch = pitchMul;
    if (priority !== 'ui') {
      pitch *= 1 + (this.sfxRng() * 2 - 1) * 0.03;
      gain *= 1 + (this.sfxRng() * 2 - 1) * 0.05;
    }
    gain = clamp(gain, 0.05, 2.5);
    pitch = clamp(pitch, 0.5, 2.2);

    let duration = 0;
    try {
      const bus: VoiceBus = makeVoiceBus(ctx, this.sfxBus, this.sfxSend, this.buffers, this.sfxRng);
      duration = playSfxVoice(bus, name, { gain, pitch, when: ctx.currentTime + 0.012 });
    } catch {
      duration = 0;
    }
    if (!(duration > 0)) return;

    this.sfxPlayed++;
    this.activeSfxVoices++;
    const timer = setTimeout(() => {
      this.voiceTimers.delete(timer);
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
    }, duration * 1000 + 80);
    this.voiceTimers.add(timer);
  }
}

/** Create an isolated engine instance (tests/advanced usage). Prefer the `audio` singleton. */
export function createAudioEngine(): AudioEngineImpl {
  return new AudioEngineImpl();
}
