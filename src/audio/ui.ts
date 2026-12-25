/**
 * Frostfall — automatic UI feedback.
 *
 * The app shell unlocks audio on the first pointer/key gesture and routes game
 * events through `handleGameEvents`. This small module adds the remaining
 * "UI layer" sounds without requiring every button to know about audio:
 *
 *  - any pointerdown / keydown unlocks audio (so the very first click sounds);
 *  - clicking an interactive element plays `uiClick` (checkboxes/radios play
 *    `uiToggle`, range sliders play `uiClick`);
 *  - hovering an interactive element plays a very quiet `uiHover`;
 *  - Enter/Space on a focused control plays `uiClick`;
 *  - any element may override the sound with `data-sfx="uiConfirm"` (or any
 *    canonical name / alias, e.g. `data-sfx="back"`).
 *
 * All sounds still pass through the engine's shared throttle, so an app that
 * also calls `playSfx` for the same click never double-fires. Call
 * `attachUiFeedback(audio).detach()` to remove the listeners; HMR disposal in
 * index.ts does this automatically.
 */

import type { AudioEngine, SfxName } from './types';
import { resolveSfxName } from './types';

export interface UiFeedbackOptions {
  /** Play `uiClick` on pointer/activation of interactive elements. Default true. */
  clicks?: boolean;
  /** Play `uiHover` when the pointer enters a new interactive element. Default true. */
  hovers?: boolean;
}

export interface UiFeedbackHandle {
  /** Remove all listeners. Safe to call more than once. */
  detach(): void;
}

/** Elements that should click: buttons, links, ARIA buttons, summaries, anything tagged with data-sfx. */
const CLICK_SELECTOR = 'button, [role="button"], a[href], summary, [data-sfx]';
/** Elements that should hover: the click set plus form controls. */
const HOVER_SELECTOR = `${CLICK_SELECTOR}, input[type="checkbox"], input[type="radio"], select`;

function isDisabled(el: Element): boolean {
  if ((el as HTMLButtonElement).disabled === true) return true;
  if (el.getAttribute('aria-disabled') === 'true') return true;
  if (el.getAttribute('data-sfx-mute') !== null) return true;
  return false;
}

function findInteractive(target: EventTarget | null, selector: string): Element | null {
  if (!target || typeof (target as Element).closest !== 'function') return null;
  try {
    const el = (target as Element).closest(selector);
    if (!el || isDisabled(el)) return null;
    return el;
  } catch {
    return null;
  }
}

/** Choose the sound for an interactive element: data-sfx override, toggle for checks, else click. */
function soundFor(el: Element): SfxName {
  const explicit = resolveSfxName(el.getAttribute('data-sfx'));
  if (explicit) return explicit;
  if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) return 'uiToggle';
  return 'uiClick';
}

/**
 * Attach global UI sound listeners for the singleton engine. Returns a handle
 * whose `detach()` removes them. Safe to call in SSR/Node (returns a no-op).
 */
export function attachUiFeedback(engine: AudioEngine, options: UiFeedbackOptions = {}): UiFeedbackHandle {
  const clicks = options.clicks !== false;
  const hovers = options.hovers !== false;

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { detach(): void {} };
  }

  let attached = true;
  let hovered: Element | null = null;

  const safeUnlock = (): void => {
    try {
      void engine.unlock();
    } catch {
      // Audio is optional.
    }
  };
  const safePlay = (name: SfxName): void => {
    try {
      engine.playSfx(name);
    } catch {
      // Audio is optional.
    }
  };

  const onPointerDown = (event: PointerEvent): void => {
    // Any pointer gesture is a valid unlock gesture — even on empty canvas.
    safeUnlock();
    if (!clicks || event.button > 0) return;
    const el = findInteractive(event.target, CLICK_SELECTOR);
    if (el) safePlay(soundFor(el));
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    // Only a real, non-repeat key press is an unlock gesture.
    if (event.repeat) return;
    safeUnlock();
    if (!clicks) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const active = document.activeElement;
    const el = findInteractive(active, CLICK_SELECTOR);
    if (!el) return;
    if (el instanceof HTMLAnchorElement) return; // browsers trigger link activation themselves
    safePlay(soundFor(el));
  };

  const onPointerOver = (event: PointerEvent): void => {
    if (!hovers || event.pointerType === 'touch' || event.buttons !== 0) return;
    const el = findInteractive(event.target, HOVER_SELECTOR);
    if (!el || el === hovered) return;
    hovered = el;
    safePlay('uiHover');
  };

  const onPointerOut = (event: PointerEvent): void => {
    if (!hovered) return;
    const related = event.relatedTarget;
    if (related && typeof (hovered as Node).contains === 'function' && (hovered as Node).contains(related as Node)) return;
    hovered = null;
  };

  const onBlur = (): void => {
    hovered = null;
  };

  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('pointerover', onPointerOver, true);
  window.addEventListener('pointerout', onPointerOut, true);
  window.addEventListener('blur', onBlur);

  return {
    detach(): void {
      if (!attached) return;
      attached = false;
      try {
        window.removeEventListener('pointerdown', onPointerDown, true);
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('pointerover', onPointerOver, true);
        window.removeEventListener('pointerout', onPointerOut, true);
        window.removeEventListener('blur', onBlur);
      } catch {
        // ignore
      }
    },
  };
}
