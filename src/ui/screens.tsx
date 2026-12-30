/**
 * Frostfall — non-gameplay screens.
 *
 * Exports (see docs/SCREENS_NOTES.md for the full integration contract):
 *   TitleScreen, CampaignScreen, ManualModal, SettingsModal, PauseModal,
 *   ResultsModal, ConfirmDialog, FROSTFALL_HOTKEYS
 *
 * Every modal renders through a portal, traps focus, locks body scroll, restores
 * focus when it closes and handles its own Escape / backdrop behaviour. Modals
 * register on a small stack so a nested ConfirmDialog is the only layer that
 * reacts to Escape / Tab while it is open.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Castle,
  Check,
  ChevronRight,
  Coins,
  Crown,
  Download,
  Flag,
  Heart,
  Lock,
  LogOut,
  Map as MapIcon,
  Monitor,
  Moon,
  MoonStar,
  Music2,
  Play,
  RotateCcw,
  Shield,
  ShieldCheck,
  Skull,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sunrise,
  Swords,
  Trash2,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import './screens.css';
import { DIFFICULTIES, DIFFICULTY_ORDER, MAP_ORDER, MAPS } from '../game/data';
import type { Biome, DifficultyId, GameStats, MapId } from '../game/types';
import type { Progress, SavedRun, Settings } from '../state/storage';
import { bestScoreFor, isMapUnlocked } from '../state/storage';
import { CitadelScene, FrostSigil, GradeSeal, MapMiniature } from './menu-art';
import type { SealTone } from './menu-art';
import { MANUAL_TABS, ManualContent } from './menu-manual';
import type { ManualTabId } from './menu-manual';

export { MANUAL_TABS } from './menu-manual';
export type { ManualTabId } from './menu-manual';
export {
  AbilityGlyph,
  CitadelScene,
  EnemyGlyph,
  FrostSigil,
  GradeSeal,
  MapMiniature,
  Snowfall,
  TowerGlyph,
} from './menu-art';
export type { CitadelSceneProps, SceneMood, SceneVariant, SealTone } from './menu-art';

/* -------------------------------------------------------------------------- */
/* Constants & tiny helpers                                                    */
/* -------------------------------------------------------------------------- */

export const FROSTFALL_HOTKEYS = {
  towerSlots: ['1', '2', '3', '4', '5', '6'],
  abilities: { nova: 'Q', starfall: 'W', rally: 'E' },
  callWave: ['Space', 'N'],
  pause: 'P',
  mute: 'M',
  cancel: 'Escape',
} as const;

const NUMBER_FMT = new Intl.NumberFormat('en-US');

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return NUMBER_FMT.format(Math.round(value));
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

const BIOME_LABEL: Record<Biome, string> = {
  glacier: 'Glacier',
  twilight: 'Twilight',
  eclipse: 'Eclipse',
  drowned: 'Drowned',
  ember: 'Cinder',
  astral: 'Astral',
};

const BIOME_ROAD: Record<Biome, string> = {
  glacier: 'Glacier road',
  twilight: 'Twilight crossing',
  eclipse: 'Eclipse road',
  drowned: 'Drowned causeway',
  ember: 'Cinder forge',
  astral: 'Riven sky',
};

/* -------------------------------------------------------------------------- */
/* Modal layer: focus trap, scroll lock, Escape stack                          */
/* -------------------------------------------------------------------------- */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Open modal ids, oldest first. Only the top layer reacts to Escape / Tab. */
const modalStack: string[] = [];
const modalPanels = new Map<string, HTMLElement | null>();
let scrollLocks = 0;
let previousBodyOverflow = '';

function lockBodyScroll(): void {
  if (typeof document === 'undefined') return;
  if (scrollLocks === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLocks += 1;
}

function unlockBodyScroll(): void {
  if (typeof document === 'undefined') return;
  scrollLocks = Math.max(0, scrollLocks - 1);
  if (scrollLocks === 0) document.body.style.overflow = previousBodyOverflow;
}

function getFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false;
    if (el.closest('[hidden]') || el.closest('[aria-hidden="true"]')) return false;
    if (el.tabIndex < 0) return false;
    return el.getClientRects().length > 0;
  });
}

interface ModalLayerOptions {
  onEscape?: () => void;
  initialFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * Registers a dialog layer: locks body scroll, moves focus into the layer,
 * traps Tab, handles Escape (top layer only) and restores focus on close.
 */
function useModalLayer({ onEscape, initialFocusRef }: ModalLayerOptions) {
  const id = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  // Captured once per mounted layer: StrictMode's simulated remount must not
  // overwrite the opener with the dialog's own initial focus.
  const restoreRef = useRef<HTMLElement | null>(null);
  const cfg = useRef({ onEscape, initialFocusRef });
  cfg.current = { onEscape, initialFocusRef };

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return undefined;
    if (restoreRef.current === null) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && !panel.contains(active)) restoreRef.current = active;
    }
    const restore = restoreRef.current;
    if (!modalStack.includes(id)) modalStack.push(id);
    modalPanels.set(id, panel);
    lockBodyScroll();
    (cfg.current.initialFocusRef?.current ?? panel).focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== id) return;
      if (event.key === 'Escape') {
        if (cfg.current.onEscape) {
          event.preventDefault();
          event.stopPropagation();
          cfg.current.onEscape();
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const root = panelRef.current;
      if (!root) return;
      const items = getFocusable(root);
      if (items.length === 0) {
        event.preventDefault();
        root.focus({ preventScroll: true });
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      const index = active ? items.indexOf(active) : -1;
      if (event.shiftKey) {
        if (index <= 0) {
          event.preventDefault();
          items[items.length - 1].focus();
        }
      } else if (index === -1 || index === items.length - 1) {
        event.preventDefault();
        items[0].focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      unlockBodyScroll();
      const i = modalStack.lastIndexOf(id);
      if (i >= 0) modalStack.splice(i, 1);
      modalPanels.delete(id);
      // Hand focus back deliberately. If another modal is now on top:
      //  - closing a nested dialog returns focus to its trigger inside the parent layer;
      //  - swapping one modal for another leaves focus wherever the new layer put it.
      window.requestAnimationFrame(() => {
        const topId = modalStack[modalStack.length - 1];
        const top = topId ? modalPanels.get(topId) : null;
        if (top && top.isConnected) {
          if (restore && restore.isConnected && top.contains(restore)) {
            restore.focus({ preventScroll: true });
          } else if (!top.contains(document.activeElement)) {
            top.focus({ preventScroll: true });
          }
          return;
        }
        if (restore && restore.isConnected) restore.focus({ preventScroll: true });
      });
    };
  }, [id]);

  return { id, panelRef };
}

interface ModalShellProps {
  labelledBy: string;
  describedBy?: string;
  role?: 'dialog' | 'alertdialog';
  className?: string;
  backdropClassName?: string;
  onEscape?: () => void;
  onBackdrop?: () => void;
  initialFocusRef?: RefObject<HTMLElement | null>;
  reducedMotion?: boolean;
  children: ReactNode;
}

function ModalShell({
  labelledBy,
  describedBy,
  role = 'dialog',
  className = '',
  backdropClassName = '',
  onEscape,
  onBackdrop,
  initialFocusRef,
  reducedMotion,
  children,
}: ModalShellProps) {
  const { panelRef } = useModalLayer({ onEscape, initialFocusRef });
  return createPortal(
    <div
      className={cx('ff-modal-backdrop', backdropClassName)}
      data-reduced-motion={reducedMotion ? 'true' : undefined}
      onMouseDown={(event) => {
        if (event.button === 0 && event.target === event.currentTarget && onBackdrop) onBackdrop();
      }}
    >
      <div
        ref={panelRef}
        className={cx('ff-modal-panel', className)}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

function ModalCloseButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" className="ff-modal-close" onClick={onClick} aria-label={label}>
      <X size={18} aria-hidden="true" />
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* TitleScreen                                                                 */
/* -------------------------------------------------------------------------- */

export interface TitleSavedSummary {
  mapId: MapId;
  difficulty: DifficultyId;
  wave: number;
  lives?: number;
  maxLives?: number;
  endless?: boolean;
}

export interface TitleScreenProps {
  /** Saved run from storage (`SavedRun`); takes precedence over `savedSummary`. */
  savedRun?: SavedRun | null;
  /** Lightweight alternative to `savedRun` when the parent only keeps a summary. */
  savedSummary?: TitleSavedSummary | null;
  /** Persistent records. Used for the chronicle strip and the Continue meta. */
  progress?: Progress | null;
  reducedMotion?: boolean;
  onContinue?: () => void;
  onNewVigil: () => void;
  onOpenManual?: () => void;
  onOpenSettings?: () => void;
}

function normalizeTitleRun(savedRun?: SavedRun | null, savedSummary?: TitleSavedSummary | null): TitleSavedSummary | null {
  if (savedSummary) return savedSummary;
  if (savedRun && savedRun.state) {
    const s = savedRun.state;
    return {
      mapId: s.mapId,
      difficulty: s.difficulty,
      wave: s.wave,
      lives: s.lives,
      maxLives: s.maxLives,
      endless: s.endless,
    };
  }
  return null;
}

function summarizeProgress(progress?: Progress | null): { held: number; best: number; endlessBest: number } {
  if (!progress) return { held: 0, best: 0, endlessBest: 0 };
  let held = 0;
  let best = 0;
  let endlessBest = 0;
  for (const id of MAP_ORDER) {
    const rec = progress.maps?.[id];
    if (!rec) continue;
    if (DIFFICULTY_ORDER.some((d) => rec.cleared?.[d])) held += 1;
    for (const d of DIFFICULTY_ORDER) best = Math.max(best, rec.bestScore?.[d] ?? 0);
    endlessBest = Math.max(endlessBest, rec.endlessBest ?? 0);
  }
  return { held, best, endlessBest };
}

export function TitleScreen({
  savedRun,
  savedSummary,
  progress,
  reducedMotion,
  onContinue,
  onNewVigil,
  onOpenManual,
  onOpenSettings,
}: TitleScreenProps) {
  const run = normalizeTitleRun(savedRun, savedSummary);
  const runMap = run ? MAPS[run.mapId] : null;
  const runDiff = run ? DIFFICULTIES[run.difficulty] : null;
  const canContinue = Boolean(run && runMap && runDiff && onContinue);
  const { held, best, endlessBest } = useMemo(() => summarizeProgress(progress), [progress]);
  const hasChronicle = held > 0 || best > 0 || endlessBest > 0;
  const endlessRun = Boolean(run && (run.endless || run.wave > 20));

  return (
    <main className="ff-title" data-reduced-motion={reducedMotion ? 'true' : undefined}>
      <CitadelScene variant="title" reducedMotion={reducedMotion} />
      <div className="ff-title-veil" aria-hidden="true" />

      <div className="ff-title-content">
        <header className="ff-title-topbar">
          <div className="ff-title-topbar-brand">
            <FrostSigil size={24} />
            <span>The Northern Watch</span>
          </div>
          <p className="ff-title-topbar-note">An original tower defense</p>
        </header>

        <div className="ff-title-copy">
          <p className="ff-title-eyebrow">
            <span className="ff-title-eyebrow-rule" aria-hidden="true" />
            <span>A tale of the long night</span>
            <span className="ff-title-eyebrow-rule" aria-hidden="true" />
          </p>

          <h1 className="ff-title-wordmark" aria-label="Frostfall">
            Frostfall
          </h1>

          <div className="ff-title-divider" aria-hidden="true">
            <span className="ff-title-divider-line" />
            <FrostSigil size={30} />
            <span className="ff-title-divider-line" />
          </div>

          <p className="ff-title-subtitle">The Last Bastion</p>
          <p className="ff-title-tagline">
            The dead have found the northern road. For one last vigil, the light is yours to keep.
          </p>

          <nav className="ff-title-actions" aria-label="Main menu">
            {canContinue && run && runMap && runDiff ? (
              <button
                type="button"
                className="ff-title-action ff-title-action--primary"
                onClick={onContinue}
                aria-label={`Continue vigil — ${runMap.name}, ${runDiff.name}, wave ${run.wave}`}
              >
                <span className="ff-title-action-icon" aria-hidden="true">
                  <Play size={18} strokeWidth={2.2} />
                </span>
                <span className="ff-title-action-text">
                  <span className="ff-title-action-label">Continue Vigil</span>
                  <span className="ff-title-action-meta">
                    {runMap.name} · Wave {run.wave}
                    {endlessRun ? ' · Endless' : ''} · {runDiff.name}
                  </span>
                </span>
                <ChevronRight className="ff-title-action-arrow" size={18} aria-hidden="true" />
              </button>
            ) : null}

            {canContinue ? (
              <button type="button" className="ff-title-action ff-title-action--ghost" onClick={onNewVigil}>
                <span className="ff-title-action-icon" aria-hidden="true">
                  <Swords size={17} />
                </span>
                <span className="ff-title-action-text">
                  <span className="ff-title-action-label">New Vigil</span>
                  <span className="ff-title-action-meta">Choose a pass and begin a fresh watch</span>
                </span>
                <ChevronRight className="ff-title-action-arrow" size={17} aria-hidden="true" />
              </button>
            ) : (
              <button type="button" className="ff-title-action ff-title-action--primary" onClick={onNewVigil}>
                <span className="ff-title-action-icon" aria-hidden="true">
                  <Swords size={18} strokeWidth={2} />
                </span>
                <span className="ff-title-action-text">
                  <span className="ff-title-action-label">New Vigil</span>
                  <span className="ff-title-action-meta">Take up the watch and choose your pass</span>
                </span>
                <ChevronRight className="ff-title-action-arrow" size={18} aria-hidden="true" />
              </button>
            )}

            <div className="ff-title-action-row">
              {onOpenManual ? (
                <button type="button" className="ff-title-action ff-title-action--quiet" onClick={onOpenManual}>
                  <span className="ff-title-action-icon" aria-hidden="true">
                    <BookOpen size={17} />
                  </span>
                  <span className="ff-title-action-label">How to Play</span>
                </button>
              ) : null}
              {onOpenSettings ? (
                <button type="button" className="ff-title-action ff-title-action--quiet" onClick={onOpenSettings}>
                  <span className="ff-title-action-icon" aria-hidden="true">
                    <SlidersHorizontal size={17} />
                  </span>
                  <span className="ff-title-action-label">Settings</span>
                </button>
              ) : null}
            </div>
          </nav>

          <div className="ff-title-chronicle" aria-live="polite">
            {hasChronicle ? (
              <>
                <span className="ff-title-chronicle-item">
                  <ShieldCheck size={14} aria-hidden="true" /> Passes held{' '}
                  <strong>
                    {held} <span className="ff-title-chronicle-of">/ {MAP_ORDER.length}</span>
                  </strong>
                </span>
                {best > 0 ? (
                  <span className="ff-title-chronicle-item">
                    <Trophy size={14} aria-hidden="true" /> Highest score <strong>{formatNumber(best)}</strong>
                  </span>
                ) : null}
                {endlessBest > 0 ? (
                  <span className="ff-title-chronicle-item">
                    <Moon size={14} aria-hidden="true" /> Endless best <strong>Wave {endlessBest}</strong>
                  </span>
                ) : null}
              </>
            ) : (
              <span className="ff-title-chronicle-empty">
                <Snowflake size={14} aria-hidden="true" /> No vigil has been kept yet. The gate awaits its first warden.
              </span>
            )}
          </div>
        </div>

        <footer className="ff-title-footer">
          <p className="ff-title-credit">Inspired by the classic Warcraft III custom tower-defense maps.</p>
          <p className="ff-title-credit ff-title-credit--fine">
            An original game — not affiliated with Blizzard Entertainment. All Frostfall art and writing are original.
          </p>
        </footer>
      </div>
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* CampaignScreen                                                              */
/* -------------------------------------------------------------------------- */

export interface CampaignScreenProps {
  progress: Progress;
  onStart: (mapId: MapId, difficulty: DifficultyId) => void;
  onBack: () => void;
  onOpenManual?: () => void;
  onOpenSettings?: () => void;
  reducedMotion?: boolean;
  /** Uncontrolled initial selection. */
  initialMapId?: MapId;
  initialDifficulty?: DifficultyId;
  /** Controlled selection — pass both the value and its change callback. */
  mapId?: MapId;
  onMapChange?: (mapId: MapId) => void;
  difficulty?: DifficultyId;
  onDifficultyChange?: (difficulty: DifficultyId) => void;
}

function isMapClearedAny(progress: Progress, mapId: MapId): boolean {
  const rec = progress.maps?.[mapId];
  if (!rec) return false;
  return DIFFICULTY_ORDER.some((d) => Boolean(rec.cleared?.[d]));
}

const PASS_PAGE_SIZE = 3;

function pickInitialMap(progress: Progress): MapId {
  for (const id of MAP_ORDER) {
    if (isMapUnlocked(progress, id) && !isMapClearedAny(progress, id)) return id;
  }
  for (let i = MAP_ORDER.length - 1; i >= 0; i -= 1) {
    if (isMapUnlocked(progress, MAP_ORDER[i])) return MAP_ORDER[i];
  }
  return MAP_ORDER[0];
}

export function CampaignScreen({
  progress,
  onStart,
  onBack,
  onOpenManual,
  onOpenSettings,
  reducedMotion,
  initialMapId,
  initialDifficulty,
  mapId: mapIdProp,
  onMapChange,
  difficulty: difficultyProp,
  onDifficultyChange,
}: CampaignScreenProps) {
  const [innerMapId, setInnerMapId] = useState<MapId>(() => initialMapId ?? pickInitialMap(progress));
  const [innerDifficulty, setInnerDifficulty] = useState<DifficultyId>(initialDifficulty ?? 'warden');
  const mapId = mapIdProp ?? innerMapId;
  const difficulty = difficultyProp ?? innerDifficulty;
  const diffRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const pageCount = Math.max(1, Math.ceil(MAP_ORDER.length / PASS_PAGE_SIZE));
  const pageIndex = Math.min(
    pageCount - 1,
    Math.max(0, Math.floor(Math.max(0, MAP_ORDER.indexOf(mapId)) / PASS_PAGE_SIZE)),
  );
  const pageStart = pageIndex * PASS_PAGE_SIZE;
  const pageMaps = MAP_ORDER.slice(pageStart, pageStart + PASS_PAGE_SIZE);

  const goToPage = (nextPage: number) => {
    const target = MAP_ORDER[Math.min(pageCount - 1, Math.max(0, nextPage)) * PASS_PAGE_SIZE];
    if (!target) return;
    if (mapIdProp === undefined) setInnerMapId(target);
    onMapChange?.(target);
  };

  const selectMap = (next: MapId) => {
    // A sealed pass stays inert — clicking it must never clear the current valid selection.
    if (!isMapUnlocked(progress, next)) return;
    if (mapIdProp === undefined) setInnerMapId(next);
    onMapChange?.(next);
  };
  const selectDifficulty = (next: DifficultyId) => {
    if (difficultyProp === undefined) setInnerDifficulty(next);
    onDifficultyChange?.(next);
  };

  // Escape returns to the title only when no modal is layered above the campaign.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (modalStack.length > 0) return;
      onBack();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack]);

  const map = MAPS[mapId];
  const diff = DIFFICULTIES[difficulty];
  const mapIndex = Math.max(0, MAP_ORDER.indexOf(mapId));
  const unlocked = isMapUnlocked(progress, mapId);
  const prevMap = map.unlockAfter ? MAPS[map.unlockAfter] : null;
  const best = bestScoreFor(progress, mapId, difficulty);
  const heldAny = isMapClearedAny(progress, mapId);
  const heldThis = Boolean(progress.maps?.[mapId]?.cleared?.[difficulty]);
  const clearedDiffs = DIFFICULTY_ORDER.filter((d) => progress.maps?.[mapId]?.cleared?.[d]);
  const heldCount = MAP_ORDER.filter((id) => isMapClearedAny(progress, id)).length;

  const onDifficultyKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % DIFFICULTY_ORDER.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = DIFFICULTY_ORDER.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const nextId = DIFFICULTY_ORDER[next];
    selectDifficulty(nextId);
    window.requestAnimationFrame(() => diffRefs.current[next]?.focus());
  };

  const handleStart = () => {
    if (!unlocked) return;
    onStart(mapId, difficulty);
  };

  return (
    <div className="ff-campaign" data-reduced-motion={reducedMotion ? 'true' : undefined}>
      <CitadelScene variant="campaign" reducedMotion={reducedMotion} />
      <div className="ff-campaign-veil" aria-hidden="true" />

      <div className="ff-campaign-content">
        <header className="ff-campaign-header">
          <button type="button" className="ff-campaign-back" onClick={onBack}>
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back</span>
          </button>

          <div className="ff-campaign-heading">
            <FrostSigil size={34} className="ff-campaign-heading-sigil" />
            <div className="ff-campaign-heading-text">
              <p className="ff-campaign-eyebrow">The Northern Watch</p>
              <h1 className="ff-campaign-title">Choose Your Vigil</h1>
            </div>
          </div>

          <div className="ff-campaign-header-actions">
            {onOpenManual ? (
              <button type="button" className="ff-campaign-head-btn" onClick={onOpenManual}>
                <BookOpen size={15} aria-hidden="true" />
                <span>Field Manual</span>
              </button>
            ) : null}
            {onOpenSettings ? (
              <button type="button" className="ff-campaign-head-btn" onClick={onOpenSettings}>
                <SlidersHorizontal size={15} aria-hidden="true" />
                <span>Settings</span>
              </button>
            ) : null}
          </div>
        </header>

        <main className="ff-campaign-main">
          {pageCount > 1 ? (
            <div className="ff-campaign-pages" role="group" aria-label="Pass archive">
              {Array.from({ length: pageCount }, (_, p) => {
                const slice = MAP_ORDER.slice(p * PASS_PAGE_SIZE, p * PASS_PAGE_SIZE + PASS_PAGE_SIZE);
                const first = MAPS[slice[0]];
                const last = MAPS[slice[slice.length - 1]];
                const open = slice.filter((id) => isMapUnlocked(progress, id)).length;
                const range = first.numeral === last.numeral ? `Pass ${first.numeral}` : `Passes ${first.numeral}–${last.numeral}`;
                const archiveName = p === 0 ? 'The First Watch' : 'The Deeper Dark';
                return (
                  <button
                    key={p}
                    type="button"
                    className={cx('ff-campaign-page', pageIndex === p && 'is-active')}
                    aria-pressed={pageIndex === p}
                    aria-label={`${archiveName}: ${range}. ${open} of ${slice.length} unsealed.`}
                    onClick={() => goToPage(p)}
                  >
                    <span className="ff-campaign-page-kicker">{archiveName}</span>
                    <span className="ff-campaign-page-label">{range}</span>
                    <span className="ff-campaign-page-open">
                      {open === slice.length ? 'All unsealed' : open === 0 ? 'Sealed' : `${open} of ${slice.length} open`}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
          <div className="ff-campaign-cards" data-page-count={pageMaps.length} role="group" aria-label="Choose a pass">
            {pageMaps.map((id) => {
              const card = MAPS[id];
              const globalIndex = MAP_ORDER.indexOf(id);
              const cardUnlocked = isMapUnlocked(progress, id);
              const cardPrev = card.unlockAfter ? MAPS[card.unlockAfter] : null;
              const selected = id === mapId;
              const cardHeld = isMapClearedAny(progress, id);
              const cardHeldThis = Boolean(progress.maps?.[id]?.cleared?.[difficulty]);
              const cardBest = bestScoreFor(progress, id, difficulty);
              const label = [
                `Pass ${card.numeral} — ${card.name}. ${card.difficultyLabel}.`,
                cardBest > 0 ? `Best ${diff.name} score ${formatNumber(cardBest)}.` : 'No record on this trial yet.',
                cardUnlocked ? 'Unlocked.' : `Sealed — clear ${cardPrev?.name ?? 'the previous pass'} to unseal.`,
                selected ? 'Selected.' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <button
                  key={id}
                  type="button"
                  className={cx(
                    'ff-campaign-card',
                    selected && 'ff-campaign-card--selected',
                    !cardUnlocked && 'ff-campaign-card--locked',
                  )}
                  data-biome={card.biome}
                  style={{ '--ff-map-accent': card.accent } as CSSProperties}
                  aria-pressed={selected}
                  aria-label={label}
                  onClick={() => selectMap(id)}
                >
                  <span className="ff-campaign-card-art">
                    <MapMiniature map={card} />
                    <span className="ff-campaign-card-art-shade" aria-hidden="true" />
                    <span className="ff-campaign-card-numeral" aria-hidden="true">
                      {card.numeral}
                    </span>
                    <span className="ff-campaign-card-biome" aria-hidden="true">
                      {BIOME_LABEL[card.biome]}
                    </span>
                    {cardHeld && cardUnlocked ? (
                      <span className="ff-campaign-card-held">
                        <Check size={12} strokeWidth={2.6} aria-hidden="true" /> Gate Held
                      </span>
                    ) : null}
                    {!cardUnlocked ? (
                      <span className="ff-campaign-card-sealed">
                        <span className="ff-campaign-card-lockicon">
                          <Lock size={18} aria-hidden="true" />
                        </span>
                        <strong>Sealed Pass</strong>
                        <span>Clear {cardPrev?.name ?? 'the previous pass'} to unseal</span>
                      </span>
                    ) : null}
                  </span>

                  <span className="ff-campaign-card-body">
                    <span className="ff-campaign-card-topline">
                      <span className="ff-campaign-card-tier">
                        <span className="ff-campaign-card-tier-word">Pass</span> {card.numeral}
                      </span>
                      <span className="ff-campaign-card-level">
                        <span className="ff-campaign-pips" aria-hidden="true">
                          {MAP_ORDER.map((_, pip) => (
                            <i key={pip} data-on={pip <= globalIndex ? 'true' : 'false'} />
                          ))}
                        </span>
                        {card.difficultyLabel}
                      </span>
                    </span>

                    <span className="ff-campaign-card-name">{card.name}</span>
                    <span className="ff-campaign-card-subtitle">{card.subtitle}</span>

                    <span className="ff-campaign-card-foot">
                      <span className="ff-campaign-card-best">
                        <Trophy size={13} aria-hidden="true" />
                        {cardBest > 0 ? (
                          <>
                            Best <strong>{formatNumber(cardBest)}</strong>
                          </>
                        ) : (
                          'No record yet'
                        )}
                      </span>
                      {cardHeldThis && cardUnlocked ? (
                        <span className="ff-campaign-card-thisheld">
                          <Check size={11} strokeWidth={2.6} aria-hidden="true" /> {diff.name}
                        </span>
                      ) : cardHeld && cardUnlocked && clearedDiffs.length > 0 ? (
                        <span className="ff-campaign-card-thisheld ff-campaign-card-thisheld--other">
                          Held on {DIFFICULTIES[clearedDiffs[0]].name}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <section className="ff-campaign-council" aria-label="Selected pass and trial">
            <div className="ff-campaign-brief">
              <div className="ff-campaign-brief-head">
                <p className="ff-campaign-label">Selected pass</p>
                <span className="ff-campaign-brief-tier">
                  {BIOME_ROAD[map.biome]}
                </span>
              </div>
              <h2 className="ff-campaign-brief-name">
                <span className="ff-campaign-brief-numeral">{map.numeral}</span>
                {map.name}
              </h2>
              <p className="ff-campaign-brief-desc">{map.description}</p>
              <dl className="ff-campaign-facts">
                <div>
                  <dt>Watch</dt>
                  <dd>
                    20 waves <span>·</span> 4 bosses
                  </dd>
                </div>
                <div>
                  <dt>Purse</dt>
                  <dd>{map.gold} gold</dd>
                </div>
                <div>
                  <dt>Lives</dt>
                  <dd>{map.lives}</dd>
                </div>
                <div>
                  <dt>Best · {diff.name}</dt>
                  <dd>{best > 0 ? formatNumber(best) : '—'}</dd>
                </div>
              </dl>
            </div>

            <div className="ff-campaign-trials">
              <div className="ff-campaign-trials-head">
                <h2 id="ff-campaign-trials-label" className="ff-campaign-label">
                  Choose your trial
                </h2>
                <span className="ff-campaign-trials-current">
                  {diff.name} <em>· {diff.subtitle}</em>
                </span>
              </div>

              <div
                className="ff-campaign-difficulty"
                role="radiogroup"
                aria-labelledby="ff-campaign-trials-label"
              >
                {DIFFICULTY_ORDER.map((id, index) => {
                  const def = DIFFICULTIES[id];
                  const checked = id === difficulty;
                  return (
                    <button
                      key={id}
                      ref={(el) => {
                        diffRefs.current[index] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      tabIndex={checked ? 0 : -1}
                      className={cx('ff-campaign-diff', checked && 'ff-campaign-diff--selected')}
                      style={{ '--ff-diff-tone': def.tone } as CSSProperties}
                      onClick={() => selectDifficulty(id)}
                      onKeyDown={(event) => onDifficultyKeyDown(event, index)}
                    >
                      <span className="ff-campaign-diff-mark" aria-hidden="true">
                        <span />
                      </span>
                      <span className="ff-campaign-diff-text">
                        <span className="ff-campaign-diff-name">{def.name}</span>
                        <span className="ff-campaign-diff-sub">{def.subtitle}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="ff-campaign-diff-desc">{diff.description}</p>

              <ul className="ff-campaign-mods" aria-label="Trial modifiers">
                <li>
                  <span>Foe vitality</span>
                  <strong>×{diff.enemyHpMult.toFixed(2)}</strong>
                </li>
                <li>
                  <span>Foe pace</span>
                  <strong>×{diff.enemySpeedMult.toFixed(2)}</strong>
                </li>
                <li>
                  <span>Purse</span>
                  <strong>×{diff.goldMult.toFixed(2)}</strong>
                </li>
                <li>
                  <span>Lives</span>
                  <strong>×{diff.livesMult.toFixed(2)}</strong>
                </li>
                <li>
                  <span>Score</span>
                  <strong>×{diff.scoreMult.toFixed(2)}</strong>
                </li>
              </ul>
            </div>

            <div className="ff-campaign-launch">
              <button
                type="button"
                className="ff-campaign-start"
                onClick={handleStart}
                disabled={!unlocked}
                aria-describedby="ff-campaign-start-hint"
              >
                {unlocked ? (
                  <>
                    <span>Begin Vigil</span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </>
                ) : (
                  <>
                    <Lock size={16} aria-hidden="true" />
                    <span>Pass Sealed</span>
                  </>
                )}
              </button>
              {!unlocked ? (
                <p className="ff-campaign-locknote" role="status">
                  <Lock size={13} aria-hidden="true" />
                  <span>
                    Clear <strong>{prevMap?.name ?? 'the previous pass'}</strong> on any trial to unseal this road.
                  </span>
                </p>
              ) : null}
              <p id="ff-campaign-start-hint" className="ff-campaign-start-hint">
                {unlocked ? (
                  <>
                    {map.name} <span>·</span> {diff.name} trial
                  </>
                ) : (
                  'Choose an unsealed pass to begin.'
                )}
              </p>
            </div>
          </section>
        </main>

        <footer className="ff-campaign-footer">
          <p className="ff-campaign-source">
            <FrostSigil size={14} />
            <span>
              {heldCount} of {MAP_ORDER.length} passes held <span className="ff-campaign-dot">·</span> Every road ends at the gate.
            </span>
          </p>
          <p className="ff-campaign-footer-hint">
            <kbd>Esc</kbd> Return to title
          </p>
        </footer>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* ConfirmDialog                                                               */
/* -------------------------------------------------------------------------- */

export interface ConfirmDialogProps {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'default';
  icon?: 'warning' | 'restart' | 'trash' | 'abandon';
  reducedMotion?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const CONFIRM_ICONS = {
  warning: AlertTriangle,
  restart: RotateCcw,
  trash: Trash2,
  abandon: LogOut,
} as const;

/**
 * Focused confirmation dialog rendered on top of any other modal layer.
 * Escape, backdrop click or Cancel all call `onCancel`; focus starts on Cancel.
 */
export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  icon = 'warning',
  reducedMotion,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const base = useId();
  const titleId = `${base}-title`;
  const descId = `${base}-desc`;
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const Icon = CONFIRM_ICONS[icon];

  return (
    <ModalShell
      labelledBy={titleId}
      describedBy={descId}
      role="alertdialog"
      onEscape={onCancel}
      onBackdrop={onCancel}
      initialFocusRef={cancelRef}
      reducedMotion={reducedMotion}
      className="ff-modal-panel--confirm"
      backdropClassName="ff-modal-backdrop--confirm"
    >
      <div className="ff-confirm">
        <span className={cx('ff-confirm-icon', tone === 'danger' && 'ff-confirm-icon--danger')} aria-hidden="true">
          <Icon size={22} />
        </span>
        <h2 id={titleId} className="ff-confirm-title">
          {title}
        </h2>
        <div id={descId} className="ff-confirm-message">
          {message}
        </div>
        <div className="ff-confirm-actions">
          <button
            ref={cancelRef}
            type="button"
            className="ff-modal-btn ff-modal-btn--ghost"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={cx('ff-modal-btn', tone === 'danger' ? 'ff-modal-btn--danger' : 'ff-modal-btn--primary')}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
        <p className="ff-confirm-hint">
          <kbd>Esc</kbd> {cancelLabel}
        </p>
      </div>
    </ModalShell>
  );
}

/* -------------------------------------------------------------------------- */
/* ManualModal                                                                 */
/* -------------------------------------------------------------------------- */

export interface ManualModalProps {
  onClose: () => void;
  initialTab?: ManualTabId;
  /** Current wave, when opened from a paused run (adds "at this wave" numbers to abilities). */
  wave?: number;
  reducedMotion?: boolean;
  onOpenSettings?: () => void;
}

export function ManualModal({ onClose, initialTab = 'basics', wave, reducedMotion, onOpenSettings }: ManualModalProps) {
  const base = useId();
  const titleId = `${base}-title`;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [tab, setTab] = useState<ManualTabId>(initialTab);

  const index = Math.max(
    0,
    MANUAL_TABS.findIndex((t) => t.id === tab),
  );
  const active = MANUAL_TABS[index] ?? MANUAL_TABS[0];

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  const focusTab = (nextIndex: number) => {
    const count = MANUAL_TABS.length;
    const target = MANUAL_TABS[((nextIndex % count) + count) % count];
    setTab(target.id);
    window.requestAnimationFrame(() => tabRefs.current[target.id]?.focus());
  };

  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, i: number) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      focusTab(i + 1);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      focusTab(i - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusTab(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusTab(MANUAL_TABS.length - 1);
    }
  };

  return (
    <ModalShell
      labelledBy={titleId}
      onEscape={onClose}
      onBackdrop={onClose}
      reducedMotion={reducedMotion}
      className="ff-modal-panel--manual ff-manual-panel"
      backdropClassName="ff-manual-backdrop"
    >
      <header className="ff-modal-head ff-manual-head">
        <span className="ff-modal-head-icon" aria-hidden="true">
          <BookOpen size={20} />
        </span>
        <div className="ff-modal-head-text">
          <p className="ff-modal-eyebrow">The warden's field guide</p>
          <h2 id={titleId} className="ff-modal-title">
            Field Manual
          </h2>
        </div>
        <span className="ff-manual-head-chapter" aria-hidden="true">
          {active.kicker}
        </span>
        <ModalCloseButton onClick={onClose} label="Close field manual" />
      </header>

      <div className="ff-manual-layout">
        <aside className="ff-manual-side">
          <div className="ff-manual-tabs" role="tablist" aria-label="Field manual chapters" aria-orientation="vertical">
            {MANUAL_TABS.map((entry, i) => {
              const Icon = entry.icon;
              const selected = entry.id === tab;
              return (
                <button
                  key={entry.id}
                  ref={(el) => {
                    tabRefs.current[entry.id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`${base}-tab-${entry.id}`}
                  aria-selected={selected}
                  aria-controls={`${base}-panel`}
                  tabIndex={selected ? 0 : -1}
                  className={cx('ff-manual-tab', selected && 'ff-manual-tab--active')}
                  onClick={() => setTab(entry.id)}
                  onKeyDown={(event) => onTabKeyDown(event, i)}
                >
                  <span className="ff-manual-tab-icon" aria-hidden="true">
                    <Icon size={17} />
                  </span>
                  <span className="ff-manual-tab-text">
                    <span className="ff-manual-tab-label">{entry.label}</span>
                    <span className="ff-manual-tab-blurb">{entry.blurb}</span>
                  </span>
                  <span className="ff-manual-tab-num" aria-hidden="true">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="ff-manual-side-note">
            <FrostSigil size={26} />
            <p>“The North remembers those who stand.”</p>
          </div>
        </aside>

        <div className="ff-manual-main">
          <div
            ref={scrollRef}
            className="ff-manual-scroll"
            role="tabpanel"
            id={`${base}-panel`}
            aria-labelledby={`${base}-tab-${tab}`}
            tabIndex={0}
          >
            <div key={tab} className="ff-manual-chapter">
              <ManualContent tab={tab} wave={wave} onOpenSettings={onOpenSettings} />
            </div>
          </div>
          <footer className="ff-manual-foot">
            <span className="ff-manual-foot-count">
              Chapter {String(index + 1).padStart(2, '0')} / {String(MANUAL_TABS.length).padStart(2, '0')}
              <span className="ff-manual-foot-sep">·</span>
              <span className="ff-manual-foot-label">{active.label}</span>
            </span>
            <span className="ff-manual-foot-keys">
              <kbd>←</kbd>
              <kbd>→</kbd> chapters <span className="ff-manual-foot-sep">·</span> <kbd>Esc</kbd> close
            </span>
          </footer>
        </div>
      </div>
    </ModalShell>
  );
}

/* -------------------------------------------------------------------------- */
/* SettingsModal                                                               */
/* -------------------------------------------------------------------------- */

export interface SettingsModalProps {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onClose: () => void;
  /** Called after the warden confirms the in-modal reset prompt. */
  onResetProgress?: () => void;
  /** Download a JSON backup of progress, settings and the saved run. */
  onExportData?: () => void;
  /** Receives the chosen backup file; the lead validates it and asks for confirmation. */
  onImportData?: (file: File) => void;
  /** Optional inline feedback after an export or a rejected import. */
  backupNotice?: { tone: 'success' | 'danger'; message: string } | null;
  reducedMotion?: boolean;
}

function ToggleRow({
  icon: Icon,
  title,
  desc,
  checked,
  onChange,
  stateLabel,
}: {
  icon: LucideIcon;
  title: string;
  desc: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  stateLabel?: string;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="ff-settings-toggle" onClick={() => onChange(!checked)}>
      <span className="ff-settings-toggle-icon" aria-hidden="true">
        <Icon size={18} />
      </span>
      <span className="ff-settings-toggle-text">
        <span className="ff-settings-toggle-title">{title}</span>
        <span className="ff-settings-toggle-desc">{desc}</span>
      </span>
      {stateLabel ? (
        <span className={cx('ff-settings-toggle-state', checked && 'ff-settings-toggle-state--on')}>{stateLabel}</span>
      ) : null}
      <span className="ff-settings-switch" aria-hidden="true">
        <span className="ff-settings-switch-thumb" />
      </span>
    </button>
  );
}

export function SettingsModal({
  settings,
  onChange,
  onClose,
  onResetProgress,
  onExportData,
  onImportData,
  backupNotice,
  reducedMotion,
}: SettingsModalProps) {
  const base = useId();
  const titleId = `${base}-title`;
  const introId = `${base}-intro`;
  const musicId = `${base}-music`;
  const sfxId = `${base}-sfx`;
  const soundHeadingId = `${base}-sound`;
  const comfortHeadingId = `${base}-comfort`;
  const backupHeadingId = `${base}-backup`;
  const recordsHeadingId = `${base}-records`;
  const [confirmReset, setConfirmReset] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const rangeStyle = (value: number): CSSProperties =>
    ({ '--ff-range-fill': `${Math.max(0, Math.min(100, value))}%` }) as CSSProperties;

  return (
    <>
      <ModalShell
        labelledBy={titleId}
        describedBy={introId}
        onEscape={onClose}
        onBackdrop={onClose}
        reducedMotion={reducedMotion}
        className="ff-modal-panel--settings ff-settings-panel"
        backdropClassName="ff-settings-backdrop"
      >
        <header className="ff-modal-head">
          <span className="ff-modal-head-icon" aria-hidden="true">
            <SlidersHorizontal size={20} />
          </span>
          <div className="ff-modal-head-text">
            <p className="ff-modal-eyebrow">Sound &amp; comfort</p>
            <h2 id={titleId} className="ff-modal-title">
              Settings
            </h2>
          </div>
          <ModalCloseButton onClick={onClose} label="Close settings" />
        </header>

        <div className="ff-settings-body">
          <p id={introId} className="ff-settings-intro">
            Tune the evening to your liking. Changes are saved to this device as you make them.
          </p>

          <section className="ff-settings-section" aria-labelledby={soundHeadingId}>
            <h3 id={soundHeadingId} className="ff-settings-section-title">
              <span>Sound</span>
              <span className="ff-settings-section-rule" aria-hidden="true" />
            </h3>

            {settings.muted ? (
              <p className="ff-settings-mute-note" role="status">
                <VolumeX size={14} aria-hidden="true" /> All sound is muted. Your volume levels are remembered.
              </p>
            ) : null}

            <div className={cx('ff-settings-volume', settings.muted && 'ff-settings-volume--muted')}>
              <div className="ff-settings-volume-head">
                <label htmlFor={musicId} className="ff-settings-volume-label">
                  <Music2 size={16} aria-hidden="true" /> Music
                </label>
                <output htmlFor={musicId} className="ff-settings-output">
                  {settings.musicVolume}
                  <span>%</span>
                </output>
              </div>
              <input
                id={musicId}
                type="range"
                min={0}
                max={100}
                step={1}
                value={settings.musicVolume}
                onChange={(event) => onChange({ musicVolume: Number(event.target.value) })}
                className="ff-settings-range"
                style={rangeStyle(settings.musicVolume)}
                aria-valuetext={`${settings.musicVolume} percent`}
              />
            </div>

            <div className={cx('ff-settings-volume', settings.muted && 'ff-settings-volume--muted')}>
              <div className="ff-settings-volume-head">
                <label htmlFor={sfxId} className="ff-settings-volume-label">
                  <Volume2 size={16} aria-hidden="true" /> Effects
                </label>
                <output htmlFor={sfxId} className="ff-settings-output">
                  {settings.sfxVolume}
                  <span>%</span>
                </output>
              </div>
              <input
                id={sfxId}
                type="range"
                min={0}
                max={100}
                step={1}
                value={settings.sfxVolume}
                onChange={(event) => onChange({ sfxVolume: Number(event.target.value) })}
                className="ff-settings-range"
                style={rangeStyle(settings.sfxVolume)}
                aria-valuetext={`${settings.sfxVolume} percent`}
              />
            </div>

            <ToggleRow
              icon={settings.muted ? VolumeX : Volume2}
              title="Mute all sound"
              desc="Silence music and battle effects without losing your volume levels."
              checked={settings.muted}
              onChange={(next) => onChange({ muted: next })}
              stateLabel={settings.muted ? 'Muted' : 'Audible'}
            />
          </section>

          <section className="ff-settings-section" aria-labelledby={comfortHeadingId}>
            <h3 id={comfortHeadingId} className="ff-settings-section-title">
              <span>Comfort</span>
              <span className="ff-settings-section-rule" aria-hidden="true" />
            </h3>
            <div className="ff-settings-toggles">
              <ToggleRow
                icon={Wind}
                title="Reduced motion"
                desc="Calm the aurora, drifting snow and panel transitions."
                checked={settings.reducedMotion}
                onChange={(next) => onChange({ reducedMotion: next })}
              />
              <ToggleRow
                icon={Activity}
                title="Damage numbers"
                desc="Show floating damage over foes when they are struck."
                checked={settings.damageNumbers}
                onChange={(next) => onChange({ damageNumbers: next })}
              />
              <ToggleRow
                icon={Monitor}
                title="Screen shake"
                desc="Shake the battlefield on heavy impacts. Turn off for a steadier view."
                checked={settings.screenShake}
                onChange={(next) => onChange({ screenShake: next })}
              />
            </div>
          </section>

          <section className="ff-settings-section" aria-labelledby={backupHeadingId}>
            <h3 id={backupHeadingId} className="ff-settings-section-title">
              <span>Backup &amp; transfer</span>
              <span className="ff-settings-section-rule" aria-hidden="true" />
            </h3>
            <div className="ff-settings-backup">
              <span className="ff-settings-reset-icon" aria-hidden="true">
                <Download size={18} />
              </span>
              <div className="ff-settings-backup-text">
                <p className="ff-settings-toggle-title">Save data</p>
                <p className="ff-settings-toggle-desc">
                  Export campaign records, settings and the saved vigil as a JSON backup, or restore one on another
                  device. Importing always asks for confirmation and keeps an automatic pre-import copy first.
                </p>
              </div>
              <div className="ff-settings-backup-actions">
                <button
                  type="button"
                  className="ff-modal-btn ff-settings-backup-btn"
                  onClick={onExportData}
                  disabled={!onExportData}
                >
                  <Download size={13} aria-hidden="true" /> Export backup
                </button>
                <button
                  type="button"
                  className="ff-modal-btn ff-settings-backup-btn"
                  onClick={() => importInputRef.current?.click()}
                  disabled={!onImportData}
                >
                  <Upload size={13} aria-hidden="true" /> Import backup…
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="ff-settings-backup-file"
                  tabIndex={-1}
                  aria-label="Choose a Frostfall backup file"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) onImportData?.(file);
                    event.currentTarget.value = '';
                  }}
                />
              </div>
            </div>
            {backupNotice ? (
              <p
                className={cx('ff-settings-backup-note', backupNotice.tone === 'danger' && 'is-danger')}
                role={backupNotice.tone === 'danger' ? 'alert' : 'status'}
              >
                {backupNotice.message}
              </p>
            ) : null}
          </section>

          <section className="ff-settings-section" aria-labelledby={recordsHeadingId}>
            <h3 id={recordsHeadingId} className="ff-settings-section-title">
              <span>Records</span>
              <span className="ff-settings-section-rule" aria-hidden="true" />
            </h3>
            <div className="ff-settings-reset">
              <span className="ff-settings-reset-icon" aria-hidden="true">
                <Trash2 size={18} />
              </span>
              <div className="ff-settings-reset-text">
                <p className="ff-settings-toggle-title">Reset all progress</p>
                <p className="ff-settings-toggle-desc">
                  Erase every gate held, best score, endless record and unlocked pass on this device.
                </p>
              </div>
              <button
                type="button"
                className="ff-modal-btn ff-modal-btn--danger ff-settings-reset-btn"
                onClick={() => setConfirmReset(true)}
                disabled={!onResetProgress}
                title={onResetProgress ? undefined : 'Progress reset is not available'}
              >
                Reset progress…
              </button>
            </div>
          </section>
        </div>

        <footer className="ff-modal-foot">
          <p className="ff-modal-hint">
            <Shield size={13} aria-hidden="true" /> Settings are kept on this device only.
          </p>
          <button type="button" className="ff-modal-btn ff-modal-btn--primary" onClick={onClose}>
            Done
          </button>
        </footer>
      </ModalShell>

      {confirmReset ? (
        <ConfirmDialog
          icon="trash"
          tone="danger"
          title="Erase all progress?"
          message="This clears every gate you have held, every best score, endless record and unlocked pass on this device. It cannot be undone."
          confirmLabel="Erase everything"
          cancelLabel="Keep my records"
          reducedMotion={reducedMotion}
          onConfirm={() => {
            setConfirmReset(false);
            onResetProgress?.();
          }}
          onCancel={() => setConfirmReset(false)}
        />
      ) : null}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* PauseModal                                                                  */
/* -------------------------------------------------------------------------- */

export interface PauseModalProps {
  mapId: MapId;
  difficulty: DifficultyId;
  wave: number;
  lives: number;
  maxLives: number;
  gold: number;
  towers?: number;
  score?: number;
  elapsedSeconds?: number;
  endless?: boolean;
  reducedMotion?: boolean;
  onResume: () => void;
  onOpenManual?: () => void;
  onOpenSettings?: () => void;
  onRestart: () => void;
  onAbandon: () => void;
}

export function PauseModal({
  mapId,
  difficulty,
  wave,
  lives,
  maxLives,
  gold,
  towers,
  score,
  elapsedSeconds,
  endless,
  reducedMotion,
  onResume,
  onOpenManual,
  onOpenSettings,
  onRestart,
  onAbandon,
}: PauseModalProps) {
  const base = useId();
  const titleId = `${base}-title`;
  const [confirm, setConfirm] = useState<'restart' | 'abandon' | null>(null);
  const map = MAPS[mapId];
  const diff = DIFFICULTIES[difficulty];
  const isEndless = endless ?? wave > 20;

  const stats: Array<{ label: string; value: string }> = [
    { label: 'Wave', value: isEndless ? `${wave} · Endless` : `${wave} / 20` },
    { label: 'Lives', value: `${lives} / ${maxLives}` },
    { label: 'Gold', value: formatNumber(gold) },
  ];
  if (typeof towers === 'number') stats.push({ label: 'Towers', value: String(towers) });
  if (typeof elapsedSeconds === 'number') stats.push({ label: 'Elapsed', value: formatClock(elapsedSeconds) });
  if (typeof score === 'number' && score > 0) stats.push({ label: 'Score', value: formatNumber(score) });

  const wavePct = Math.max(0, Math.min(100, (Math.min(wave, 20) / 20) * 100));

  return (
    <>
      <ModalShell
        labelledBy={titleId}
        onEscape={onResume}
        onBackdrop={onResume}
        reducedMotion={reducedMotion}
        className="ff-modal-panel--pause"
        backdropClassName="ff-modal-backdrop--pause"
      >
        <header className="ff-modal-head ff-pause-head">
          <span className="ff-modal-head-icon" aria-hidden="true">
            <Moon size={20} />
          </span>
          <div className="ff-modal-head-text">
            <p className="ff-modal-eyebrow">The watch is paused</p>
            <h2 id={titleId} className="ff-modal-title">
              Vigil Paused
            </h2>
          </div>
          <ModalCloseButton onClick={onResume} label="Resume vigil" />
        </header>

        <div className="ff-pause-map">
          <span className="ff-pause-mapnum" aria-hidden="true">
            {map.numeral}
          </span>
          <div className="ff-pause-mapmeta">
            <p className="ff-pause-mapname">{map.name}</p>
            <p className="ff-pause-mapdiff">
              {diff.name} trial <span>·</span> {diff.subtitle} {isEndless ? <span>· Endless</span> : null}
            </p>
          </div>
          <FrostSigil size={46} className="ff-pause-sigil" />
        </div>

        {!isEndless ? (
          <div className="ff-pause-progress">
            <div className="ff-pause-progress-head">
              <span>Wave {wave} of 20</span>
              <span>{wave >= 20 ? 'The Hollow King waits' : `Wave ${wave} in progress`}</span>
            </div>
            <div
              className="ff-pause-bar"
              role="progressbar"
              aria-label="Wave progress"
              aria-valuemin={0}
              aria-valuemax={20}
              aria-valuenow={Math.min(wave, 20)}
            >
              <span style={{ width: `${wavePct}%` }} />
            </div>
          </div>
        ) : (
          <p className="ff-pause-endless-note">
            <Sparkles size={14} aria-hidden="true" /> Endless night — the waves will not stop.
          </p>
        )}

        <dl className="ff-pause-stats">
          {stats.map((stat) => (
            <div key={stat.label} className="ff-pause-stat">
              <dt>{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>

        <div className="ff-pause-actions">
          <button type="button" className="ff-modal-btn ff-modal-btn--primary ff-modal-btn--wide ff-pause-resume" onClick={onResume}>
            <Play size={17} aria-hidden="true" />
            <span>Resume Vigil</span>
            <kbd>Esc</kbd>
          </button>

          {onOpenManual || onOpenSettings ? (
            <div className="ff-modal-btn-row">
              {onOpenManual ? (
                <button type="button" className="ff-modal-btn ff-modal-btn--ghost" onClick={onOpenManual}>
                  <BookOpen size={16} aria-hidden="true" /> Field Manual
                </button>
              ) : null}
              {onOpenSettings ? (
                <button type="button" className="ff-modal-btn ff-modal-btn--ghost" onClick={onOpenSettings}>
                  <SlidersHorizontal size={16} aria-hidden="true" /> Settings
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="ff-pause-quiet-row">
            <button type="button" className="ff-pause-quiet-btn" onClick={() => setConfirm('restart')}>
              <RotateCcw size={14} aria-hidden="true" /> Restart Vigil
            </button>
            <span className="ff-pause-quiet-sep" aria-hidden="true">
              ·
            </span>
            <button type="button" className="ff-pause-quiet-btn ff-pause-quiet-btn--danger" onClick={() => setConfirm('abandon')}>
              <LogOut size={14} aria-hidden="true" /> Abandon to Campaign
            </button>
          </div>
        </div>
      </ModalShell>

      {confirm === 'restart' ? (
        <ConfirmDialog
          icon="restart"
          tone="danger"
          reducedMotion={reducedMotion}
          title="Restart this vigil?"
          message={
            <>
              Your towers, gold and wave progress on <strong>{map.name}</strong> will be lost, and you will begin again from
              the first preparation. Records from completed runs are kept.
            </>
          }
          confirmLabel="Restart vigil"
          cancelLabel="Keep playing"
          onConfirm={() => {
            setConfirm(null);
            onRestart();
          }}
          onCancel={() => setConfirm(null)}
        />
      ) : null}

      {confirm === 'abandon' ? (
        <ConfirmDialog
          icon="abandon"
          tone="danger"
          reducedMotion={reducedMotion}
          title="Abandon the vigil?"
          message={
            <>
              This run on <strong>{map.name}</strong> will be lost and you will return to the campaign map. Records from
              completed runs are kept.
            </>
          }
          confirmLabel="Abandon vigil"
          cancelLabel="Keep playing"
          onConfirm={() => {
            setConfirm(null);
            onAbandon();
          }}
          onCancel={() => setConfirm(null)}
        />
      ) : null}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* ResultsModal                                                                */
/* -------------------------------------------------------------------------- */

export type ResultsOutcome = 'victory' | 'defeat' | 'endless';

export interface ResultsModalProps {
  outcome: ResultsOutcome;
  mapId: MapId;
  difficulty: DifficultyId;
  score: number;
  stats: GameStats;
  wave: number;
  lives: number;
  maxLives: number;
  /** Grade computed by the lead (S / A / B / C…). Falls back to a local estimate. */
  grade?: string;
  newBest?: boolean;
  newEndlessBest?: boolean;
  endlessBest?: number;
  /** Display name of a pass unlocked by this run (e.g. "The Sundered Reach"). */
  unlockedMapName?: string | null;
  onContinueEndless?: () => void;
  onRetry: () => void;
  onCampaign: () => void;
  reducedMotion?: boolean;
}

function estimateGrade(outcome: ResultsOutcome, lives: number, maxLives: number, difficulty: DifficultyId, stats: GameStats): string {
  const cleared = Math.max(0, stats.wavesCleared || 0);
  if (outcome === 'victory') {
    const ratio = maxLives > 0 ? lives / maxLives : 0;
    if (ratio >= 0.95 || (difficulty === 'nightmare' && ratio >= 0.8)) return 'S';
    if (ratio >= 0.65) return 'A';
    if (ratio >= 0.3) return 'B';
    return 'C';
  }
  if (outcome === 'endless') {
    if (cleared >= 42) return 'S';
    if (cleared >= 32) return 'A';
    if (cleared >= 24) return 'B';
    return 'C';
  }
  if (cleared >= 19) return 'A';
  if (cleared >= 12) return 'B';
  return 'C';
}

const OUTCOME_COPY: Record<
  ResultsOutcome,
  { kicker: string; eyebrow: string; title: string; tone: SealTone; icon: LucideIcon }
> = {
  victory: {
    kicker: 'Victory',
    eyebrow: 'The vigil is kept',
    title: 'The Gate Holds',
    tone: 'gold',
    icon: Sunrise,
  },
  defeat: {
    kicker: 'Defeat',
    eyebrow: 'The long night deepens',
    title: 'The Light Falls',
    tone: 'silver',
    icon: MoonStar,
  },
  endless: {
    kicker: 'Endless Night',
    eyebrow: 'Beyond the twentieth night',
    title: 'The Vigil Ends',
    tone: 'violet',
    icon: Sparkles,
  },
};

export function ResultsModal({
  outcome,
  mapId,
  difficulty,
  score,
  stats,
  wave,
  lives,
  maxLives,
  grade,
  newBest,
  newEndlessBest,
  endlessBest,
  unlockedMapName,
  onContinueEndless,
  onRetry,
  onCampaign,
  reducedMotion,
}: ResultsModalProps) {
  const base = useId();
  const titleId = `${base}-title`;
  const { panelRef } = useModalLayer({ onEscape: onCampaign });
  const map = MAPS[mapId];
  const diff = DIFFICULTIES[difficulty];
  const copy = OUTCOME_COPY[outcome];
  const OutcomeIcon = copy.icon;
  const gradeShown = (grade && grade.trim() ? grade.trim() : estimateGrade(outcome, lives, maxLives, difficulty, stats)).toUpperCase();
  const beyond = Math.max(0, (stats.wavesCleared || 0) - 20);
  const wavesCleared = stats.wavesCleared || 0;

  let narrative: string;
  if (outcome === 'victory') {
    narrative = 'The Hollow King falls, and for the first time in twenty nights, dawn breaks over the pass.';
  } else if (outcome === 'defeat') {
    narrative = `The gate falls on wave ${wave}. The citadel goes quiet — but the North remembers those who stood.`;
  } else if (beyond > 0) {
    narrative = `You held the gate for ${beyond} ${beyond === 1 ? 'night' : 'nights'} beyond the twentieth. The night is patient; the North will remember.`;
  } else {
    narrative = 'You stepped past the twentieth night and met the endless dark. The North will remember.';
  }

  const tiles: Array<{ label: string; value: string; icon: LucideIcon }> = [
    { label: 'Wave reached', value: outcome === 'endless' ? `${wave}` : `${Math.min(Math.max(wave, 0), 20)} / 20`, icon: Flag },
    { label: 'Lives kept', value: `${Math.max(0, lives)} / ${maxLives}`, icon: Heart },
    { label: 'Enemies slain', value: formatNumber(stats.enemiesKilled || 0), icon: Skull },
    { label: 'Bosses felled', value: String(stats.bossesSlain || 0), icon: Crown },
    { label: 'Towers raised', value: String(stats.towersBuilt || 0), icon: Castle },
    { label: 'Gold earned', value: formatNumber(stats.goldEarned || 0), icon: Coins },
  ];

  return (
    <div
      className={cx('ff-results', `ff-results--${outcome}`)}
      data-outcome={outcome}
      data-reduced-motion={reducedMotion ? 'true' : undefined}
    >
      <CitadelScene variant="results" mood={outcome} reducedMotion={reducedMotion} />
      <div className="ff-results-veil" aria-hidden="true" />

      <div
        ref={panelRef}
        className="ff-results-inner"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="ff-results-head">
          <p className="ff-results-emblem" aria-hidden="true">
            <FrostSigil size={42} />
          </p>
          <p className="ff-results-eyebrow">
            <span className="ff-results-kicker">
              <OutcomeIcon size={13} aria-hidden="true" /> {copy.kicker}
            </span>
            <span className="ff-results-eyebrow-dot" aria-hidden="true">
              ◆
            </span>
            <span>{copy.eyebrow}</span>
          </p>
          <h1 id={titleId} className="ff-results-title">
            {copy.title}
          </h1>
          <p className="ff-results-meta">
            <span>
              {map.numeral} · {map.name}
            </span>
            <span className="ff-results-meta-sep" aria-hidden="true">
              —
            </span>
            <span>{diff.name} trial</span>
            {outcome === 'endless' || wave > 20 ? (
              <>
                <span className="ff-results-meta-sep" aria-hidden="true">
                  —
                </span>
                <span>Endless</span>
              </>
            ) : null}
          </p>
          <p className="ff-results-narrative">{narrative}</p>
        </header>

        <div className="ff-results-verdict">
          <div className="ff-results-seal-wrap">
            <GradeSeal grade={gradeShown} tone={copy.tone} label="Grade" />
            <p className="ff-results-seal-label">
              Mark of the Watch <span aria-hidden="true">·</span> Grade {gradeShown}
            </p>
          </div>

          <div className="ff-results-score">
            <p className="ff-results-score-label">Final score</p>
            <p className="ff-results-score-value">{formatNumber(score)}</p>
            {newBest || newEndlessBest || unlockedMapName ? (
              <div className="ff-results-badges">
                {newBest ? (
                  <span className="ff-results-badge ff-results-badge--best">
                    <Trophy size={13} aria-hidden="true" /> New best score
                  </span>
                ) : null}
                {newEndlessBest ? (
                  <span className="ff-results-badge ff-results-badge--endless">
                    <Sparkles size={13} aria-hidden="true" /> New endless record
                    {endlessBest && endlessBest > 0 ? ` · Wave ${endlessBest}` : ''}
                  </span>
                ) : null}
                {unlockedMapName ? (
                  <span className="ff-results-badge ff-results-badge--unlock">
                    <MapIcon size={13} aria-hidden="true" /> New pass unsealed — {unlockedMapName}
                  </span>
                ) : null}
              </div>
            ) : (
              <p className="ff-results-score-note">
                {outcome === 'victory'
                  ? 'The pass is yours. The chronicle is updated.'
                  : outcome === 'endless'
                    ? endlessBest && endlessBest > 0
                      ? `Endless record: wave ${endlessBest}`
                      : 'The endless road keeps its records.'
                    : `Waves cleared: ${wavesCleared}. The watch can be raised again.`}
              </p>
            )}
          </div>
        </div>

        <dl className="ff-results-stats">
          {tiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <div key={tile.label} className="ff-results-stat">
                <dt className="ff-results-stat-label">
                  <Icon size={14} aria-hidden="true" />
                  {tile.label}
                </dt>
                <dd className="ff-results-stat-value">{tile.value}</dd>
              </div>
            );
          })}
        </dl>

        <p className="ff-results-fine">
          <span>
            Damage dealt <strong>{formatNumber(stats.damageDealt || 0)}</strong>
          </span>
          <span className="ff-results-fine-sep" aria-hidden="true">
            ·
          </span>
          <span>
            Leaks <strong>{stats.leaks || 0}</strong>
          </span>
          <span className="ff-results-fine-sep" aria-hidden="true">
            ·
          </span>
          <span>
            Waves cleared <strong>{wavesCleared}</strong>
          </span>
        </p>

        <div className="ff-results-actions">
          {outcome === 'victory' && onContinueEndless ? (
            <button type="button" className="ff-results-btn ff-results-btn--primary" onClick={onContinueEndless}>
              <Sparkles size={17} aria-hidden="true" />
              <span>Continue into Endless</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            className={cx(
              'ff-results-btn',
              outcome === 'victory' && onContinueEndless ? 'ff-results-btn--ghost' : 'ff-results-btn--primary',
            )}
            onClick={onRetry}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>Retry the Vigil</span>
          </button>
          <button type="button" className="ff-results-btn ff-results-btn--ghost" onClick={onCampaign}>
            <Flag size={16} aria-hidden="true" />
            <span>Return to Campaign</span>
          </button>
        </div>

        <p className="ff-results-hint">
          <kbd>Esc</kbd> Return to campaign
        </p>
      </div>
    </div>
  );
}
