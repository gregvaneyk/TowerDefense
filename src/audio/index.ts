/**
 * Frostfall — audio entry point.
 *
 *   import { audio } from './audio';
 *
 *   // on the first user gesture (the singleton also listens for pointer/key
 *   // gestures itself and auto-plays UI click/hover feedback):
 *   void audio.unlock();
 *
 *   // reflect settings (0..100 -> 0..1):
 *   audio.setMusicVolume(settings.musicVolume / 100);
 *   audio.setSfxVolume(settings.sfxVolume / 100);
 *   audio.setMuted(settings.muted);
 *
 *   // whenever the app phase changes:
 *   audio.playMusic('menu' | 'campaign' | 'battle' | 'boss' | 'victory' | 'defeat');
 *
 *   // each frame, with the drained engine events:
 *   audio.handleGameEvents(events);
 *
 *   // optional direct UI/one-shot sounds:
 *   audio.playSfx('uiConfirm');
 *
 * Everything is procedural WebAudio — no audio assets, no autoplay before a
 * gesture, and a graceful no-op when AudioContext is unavailable.
 * See docs/AUDIO_NOTES.md for the full API, SfxName list and event mapping.
 */

import { AudioEngineImpl } from './engine';
import type { AudioEngine } from './types';
import { attachUiFeedback } from './ui';

/** The Frostfall audio singleton. */
export const audio: AudioEngine = new AudioEngineImpl();

/** Auto-wired UI feedback (click / hover / toggle, data-sfx override) + gesture unlock. */
const uiHandle = attachUiFeedback(audio);

// Vite HMR: clean up the old context and listeners before this module is replaced.
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    try {
      uiHandle.detach();
      audio.dispose();
    } catch {
      // ignore
    }
  });
}

export * from './types';
export { AudioEngineImpl, createAudioEngine } from './engine';
export {
  COMBAT_BUDGET,
  COIN_DELAY_MS,
  FROST_CHILL_DELAY_MS,
  HEX_POISON_DELAY_MS,
  MAX_CONCURRENT_SFX,
  MORTAR_FLIGHT_MS,
  SELL_COIN_DELAY_MS,
  SFX_MIN_GAP_MS,
  SFX_PRIORITY,
  SfxThrottle,
  mapGameEvent,
  sfxPriority,
} from './events';
export type { ThrottleOptions, ThrottleReason, ThrottleResult } from './events';
export { MUSIC_SCORE_META } from './music';
export type { MusicScoreMeta } from './music';
export { attachUiFeedback } from './ui';
export type { UiFeedbackHandle, UiFeedbackOptions } from './ui';
