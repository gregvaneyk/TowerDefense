import { lazy, Suspense, useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  ABILITIES,
  DIFFICULTIES,
  ENEMIES,
  MAPS,
  TOWERS,
  TOWER_ORDER,
  getWaveDef,
} from './game/data';
import * as engine from './game/engine';
import { MAX_FRAME_STEPS, SIMULATION_STEP } from './game/simulation';
import type {
  AbilityId,
  DifficultyId,
  EffectiveTowerStats,
  GameEvent,
  GameState,
  MapId,
  MasteryId,
  TargetingMode,
  ToastTone,
  TowerType,
} from './game/types';
import { audio } from './audio';
import type { GameCanvasHandle } from './render';
import {
  CampaignScreen,
  ManualModal,
  PauseModal,
  ResultsModal,
  SettingsModal,
  TitleScreen,
} from './ui/screens';
import { CoachCard, DeckHint, SpeedControls } from './ui/extras';
import { NightChronicle } from './ui/chronicle';
import {
  clearSavedRun,
  defaultProgress,
  loadAppData,
  loadSavedRun,
  loadSavedRunResult,
  saveProgress,
  saveRun,
  saveSettings,
  recordRun,
  type Progress,
  type RecoveryNotice,
  type SavedRun,
  type Settings,
} from './state/storage';
import { RecoveryBanner } from './ui/recovery-banner';
import { ImportConfirmDialog, ImportSuccessBanner } from './ui/save-transfer';
import {
  applyBackup,
  parseBackup,
  serializeBackup,
  summarizeBackup,
  type BackupSummary,
  type FrostfallBackup,
} from './state/backup';
import './styles/game.css';
import './styles/stability.css';

// Gameplay-only UI is loaded on demand, so the title/campaign screen does not pay for the
// canvas renderer, bespoke sigils or HUD styles up front. Vite emits separate chunks and CSS.
const GameCanvas = lazy(() => import('./render/GameCanvas').then((module) => ({ default: module.GameCanvas })));
const loadHud = () => import('./ui/hud');
const TopBar = lazy(() => loadHud().then((module) => ({ default: module.TopBar })));
const GameSidebar = lazy(() => loadHud().then((module) => ({ default: module.GameSidebar })));
const AbilityDock = lazy(() => loadHud().then((module) => ({ default: module.AbilityDock })));
const BossBar = lazy(() => loadHud().then((module) => ({ default: module.BossBar })));
const ToastStack = lazy(() => loadHud().then((module) => ({ default: module.ToastStack })));
const WaveBanner = lazy(() => loadHud().then((module) => ({ default: module.WaveBanner })));

type Screen = 'title' | 'campaign' | 'game';
type ModalKind = 'manual' | 'settings' | 'pause' | 'results' | null;
type Speed = 1 | 2 | 3;
type RunOutcome = 'victory' | 'defeat' | 'endless';

interface Announcement {
  wave: number;
  key: number;
  isBoss: boolean;
}

interface RunResult {
  outcome: RunOutcome;
  state: GameState;
  grade: string;
  newBestScore: boolean;
  newBestWave: boolean;
  newEndlessBest: boolean;
  unlockedMap: MapId | null;
}

interface Toast {
  id: number;
  message: string;
  title?: string;
  tone?: ToastTone;
}

const SPEEDS: Record<Speed, number> = { 1: 1, 2: 2, 3: 3 };
/**
 * Diagnostic bridge for browser QA and local development. Vite replaces `import.meta.env.DEV`
 * with `false` in a normal production build, so the bridge is tree-shaken away. A test build
 * can opt in explicitly with `VITE_FROSTFALL_DEBUG=1` (never enabled in CI's production build).
 */
const DEBUG_BRIDGE_ENABLED = import.meta.env.DEV || import.meta.env.VITE_FROSTFALL_DEBUG === '1';
const TARGETING_CYCLE: TargetingMode[] = ['first', 'last', 'strong', 'near'];
const TARGETING_LABEL: Record<TargetingMode, string> = {
  first: 'First',
  last: 'Last',
  strong: 'Strongest',
  near: 'Nearest',
};

function gradeFor(state: GameState): string {
  if (state.endless || state.phase !== 'victory') return '—';
  const lost = state.stats.livesLost;
  if (lost === 0) return 'S';
  if (lost <= 3) return 'A';
  if (lost <= 7) return 'B';
  return 'C';
}

function musicModeFor(screen: Screen, state: GameState | null): 'menu' | 'campaign' | 'battle' | 'boss' | 'victory' | 'defeat' {
  if (screen === 'title') return 'menu';
  if (screen === 'campaign' || !state) return 'campaign';
  if (state.phase === 'victory') return 'victory';
  if (state.phase === 'defeat') return 'defeat';
  if (state.enemies.some((enemy) => enemy.alive && ENEMIES[enemy.type].isBoss)) return 'boss';
  return 'battle';
}

function activePhase(state: GameState): boolean {
  return state.phase === 'prep' || state.phase === 'combat';
}

export default function App() {
  const [boot] = useState(() => loadAppData());
  const [screen, setScreen] = useState<Screen>('title');
  const [progress, setProgress] = useState<Progress>(boot.progress);
  const [settings, setSettings] = useState<Settings>(boot.settings);
  const [modal, setModal] = useState<ModalKind>(null);
  const [savedRun, setSavedRun] = useState<SavedRun | null>(boot.savedRun);
  const [recoveryNotices, setRecoveryNotices] = useState<RecoveryNotice[]>(boot.recovery);
  const [pendingImport, setPendingImport] = useState<{ backup: FrostfallBackup; summary: BackupSummary } | null>(null);
  const [backupNotice, setBackupNotice] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(() => {
    try {
      const message = sessionStorage.getItem('frostfall.importNotice.v1');
      if (message) {
        sessionStorage.removeItem('frostfall.importNotice.v1');
        return message;
      }
    } catch {
      // sessionStorage unavailable — the success banner is optional.
    }
    return null;
  });
  const [results, setResults] = useState<RunResult | null>(null);
  const [selectedTowerId, setSelectedTowerId] = useState<number | null>(null);
  const [placementType, setPlacementType] = useState<TowerType | null>(null);
  const [activeAbility, setActiveAbility] = useState<AbilityId | null>(null);
  const [speed, setSpeed] = useState<Speed>(1);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [audioReady, setAudioReady] = useState(false);
  const [, forceTick] = useReducer((value: number) => value + 1, 0);

  const stateRef = useRef<GameState | null>(null);
  const canvasRef = useRef<GameCanvasHandle | null>(null);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const blockedRef = useRef(true);
  const speedRef = useRef<Speed>(1);
  const modalReturnRef = useRef<'pause' | null>(null);
  const runActiveRef = useRef(false);
  const endedRunRef = useRef<GameState | null>(null);
  const announceIdRef = useRef(0);
  const toastIdRef = useRef(0);
  const lastMusicRef = useRef<string | null>(null);
  const shiftRef = useRef(false);
  const stateAtRender = stateRef.current;

  const blocked = screen !== 'game' || modal !== null;
  blockedRef.current = blocked;
  speedRef.current = speed;

  const st = stateRef.current;
  const map = st ? MAPS[st.mapId] : null;
  const selectedTower = st && selectedTowerId != null ? st.towers.find((tower) => tower.id === selectedTowerId) ?? null : null;
  let selectedStats: EffectiveTowerStats | undefined;
  if (st && selectedTower) {
    try {
      selectedStats = engine.getTowerStats(st, selectedTower);
    } catch {
      selectedStats = undefined;
    }
  }
  const isPaused = modal === 'pause' || modal === 'manual' || modal === 'settings';
  const desiredMusic = musicModeFor(screen, st);

  // ---------------------------------------------------------------------------
  // Toasts
  // ---------------------------------------------------------------------------
  const dismissToast = useCallback((id: string | number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback((message: string, tone: ToastTone = 'frost', title?: string) => {
    const id = ++toastIdRef.current;
    setToasts((current) => [...current.slice(-2), { id, message, tone, title }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, tone === 'danger' ? 4200 : 3200);
  }, []);

  // ---------------------------------------------------------------------------
  // Settings, audio & progress helpers
  // ---------------------------------------------------------------------------
  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((current) => {
      const next = { ...current, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const toggleMute = useCallback(() => {
    setSettings((current) => {
      const next = { ...current, muted: !current.muted };
      saveSettings(next);
      return next;
    });
  }, []);

  const changeProgress = useCallback((next: Progress) => {
    progressRef.current = next;
    setProgress(next);
    saveProgress(next);
  }, []);

  const markTutorialSeen = useCallback(() => {
    if (progressRef.current.tutorialSeen) return;
    changeProgress({ ...progressRef.current, tutorialSeen: true });
  }, [changeProgress]);

  const markManualSeen = useCallback(() => {
    if (progressRef.current.hasSeenManual) return;
    changeProgress({ ...progressRef.current, hasSeenManual: true });
  }, [changeProgress]);

  const toggleSound = useCallback(() => {
    toggleMute();
  }, [toggleMute]);

  // First user gesture unlocks the audio context.
  useEffect(() => {
    const unlock = () => {
      try {
        void audio.unlock();
      } catch {
        // Audio is optional.
      }
      setAudioReady(true);
      lastMusicRef.current = null;
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
  }, []);

  useEffect(() => {
    try {
      audio.setMusicVolume(settings.musicVolume / 100);
      audio.setSfxVolume(settings.sfxVolume / 100);
      audio.setMuted(settings.muted);
    } catch {
      // Audio is optional.
    }
  }, [settings.musicVolume, settings.sfxVolume, settings.muted]);

  useEffect(() => {
    if (lastMusicRef.current === desiredMusic) return;
    lastMusicRef.current = desiredMusic;
    try {
      audio.playMusic(desiredMusic);
    } catch {
      // Audio is optional.
    }
  }, [desiredMusic, audioReady]);

  // Track Shift so the player can place several towers without re-opening the forge.
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key === 'Shift') shiftRef.current = true;
    };
    const up = (event: KeyboardEvent) => {
      if (event.key === 'Shift') shiftRef.current = false;
    };
    const blur = () => {
      shiftRef.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  // ---------------------------------------------------------------------------
  // Run lifecycle
  // ---------------------------------------------------------------------------
  const closeTransientModal = useCallback(() => {
    if (modal === 'manual' || modal === 'settings') {
      const back = modalReturnRef.current;
      modalReturnRef.current = null;
      setModal(back === 'pause' ? 'pause' : null);
      return;
    }
    if (modal === 'pause') {
      setModal(null);
      return;
    }
  }, [modal]);

  const finishRun = useCallback(
    (finished: GameState) => {
      if (endedRunRef.current === finished) return;
      endedRunRef.current = finished;
      runActiveRef.current = false;
      const rec = recordRun(progressRef.current, finished);
      changeProgress(rec.progress);
      clearSavedRun();
      setSavedRun(null);
      const outcome: RunOutcome = finished.endless ? 'endless' : finished.phase === 'victory' ? 'victory' : 'defeat';
      setResults({
        outcome,
        state: finished,
        grade: gradeFor(finished),
        newBestScore: rec.newBestScore,
        newBestWave: rec.newBestWave,
        newEndlessBest: rec.newEndlessBest,
        unlockedMap: rec.unlockedMap,
      });
      setSelectedTowerId(null);
      setPlacementType(null);
      setActiveAbility(null);
      setAnnouncement(null);
      setModal('results');
      forceTick();
    },
    [changeProgress],
  );

  const eventHandlerRef = useRef<(events: GameEvent[], st: GameState) => void>(() => {});
  eventHandlerRef.current = (events: GameEvent[], current: GameState) => {
    for (const event of events) {
      switch (event.type) {
        case 'waveStart': {
          const def = getWaveDef(event.wave);
          setAnnouncement({ wave: event.wave, key: ++announceIdRef.current, isBoss: def.isBoss });
          setPlacementType(null);
          setActiveAbility(null);
          break;
        }
        case 'waveClear': {
          pushToast(`Wave ${event.wave} cleared · +${event.bonus} gold`, 'gold', 'The line holds');
          if (event.wave === 1) markTutorialSeen();
          break;
        }
        case 'victory':
        case 'defeat': {
          finishRun(current);
          break;
        }
        case 'bossEnrage': {
          const boss = current.enemies.find((enemy) => enemy.id === event.id);
          const name = boss ? ENEMIES[boss.type].name : 'The boss';
          pushToast(`${name} is enraged!`, 'danger', 'Beware');
          break;
        }
        case 'bossSummon': {
          const boss = current.enemies.find((enemy) => enemy.id === event.bossId);
          const name = boss ? ENEMIES[boss.type].name : 'The boss';
          pushToast(`${name} calls ${event.count} ${event.count === 1 ? ENEMIES[event.enemyType].name : `${ENEMIES[event.enemyType].name}s`}!`, 'danger', 'Reinforcements');
          break;
        }
        case 'enemyLeaked': {
          if (ENEMIES[event.enemyType].isBoss) {
            pushToast(`${ENEMIES[event.enemyType].name} broke through! −${event.leak} lives`, 'danger', 'The gate shudders');
          }
          break;
        }
        default:
          break;
      }
    }
  };

  const startGame = useCallback(
    (mapId: MapId, difficulty: DifficultyId) => {
      const next = engine.createGame({ mapId, difficulty });
      endedRunRef.current = null;
      runActiveRef.current = true;
      stateRef.current = next;
      clearSavedRun();
      setSavedRun(null);
      setResults(null);
      setModal(null);
      setSelectedTowerId(null);
      setPlacementType(null);
      setActiveAbility(null);
      setAnnouncement(null);
      setSpeed(1);
      setToasts([]);
      modalReturnRef.current = null;
      setScreen('game');
      forceTick();
    },
    [],
  );

  const continueRun = useCallback((run?: SavedRun | null) => {
    const saved = run ?? loadSavedRun() ?? savedRun;
    if (!saved) return;
    const restored: GameState = { ...saved.state, events: [] };
    endedRunRef.current = null;
    runActiveRef.current = true;
    stateRef.current = restored;
    setSavedRun(saved);
    setResults(null);
    setModal(null);
    setSelectedTowerId(null);
    setPlacementType(null);
    setActiveAbility(null);
    setAnnouncement(null);
    setSpeed(1);
    setToasts([]);
    modalReturnRef.current = null;
    setScreen('game');
    forceTick();
  }, [savedRun]);

  const leaveToCampaign = useCallback(() => {
    const current = stateRef.current;
    if (current && runActiveRef.current && activePhase(current)) {
      saveRun(current);
      setSavedRun(loadSavedRun());
    }
    runActiveRef.current = false;
    endedRunRef.current = null;
    stateRef.current = null;
    setSelectedTowerId(null);
    setPlacementType(null);
    setActiveAbility(null);
    setAnnouncement(null);
    setResults(null);
    setModal(null);
    modalReturnRef.current = null;
    setScreen('campaign');
    forceTick();
  }, []);

  const abandonRun = useCallback(() => {
    const current = stateRef.current;
    if (current && current.endless && current.stats.wavesCleared > 0) {
      const rec = recordRun(progressRef.current, current);
      changeProgress(rec.progress);
    }
    runActiveRef.current = false;
    endedRunRef.current = null;
    stateRef.current = null;
    clearSavedRun();
    setSavedRun(null);
    setSelectedTowerId(null);
    setPlacementType(null);
    setActiveAbility(null);
    setAnnouncement(null);
    setResults(null);
    setModal(null);
    modalReturnRef.current = null;
    setScreen('campaign');
    forceTick();
  }, [changeProgress]);

  const handleContinueEndless = useCallback(() => {
    const current = stateRef.current;
    if (!current) return;
    const result = engine.continueEndless(current);
    if (!result.ok) {
      pushToast(result.error ?? 'The endless night will not open.', 'danger');
      return;
    }
    endedRunRef.current = null;
    runActiveRef.current = true;
    setResults(null);
    setModal(null);
    setSpeed(1);
    setSelectedTowerId(null);
    setPlacementType(null);
    setActiveAbility(null);
    setAnnouncement(null);
    setToasts([]);
    saveRun(current);
    pushToast('The night deepens. There is no final dawn from here.', 'spirit', 'Endless vigil');
    forceTick();
  }, [pushToast]);

  const retryRun = useCallback(() => {
    const current = stateRef.current;
    if (!current) return;
    startGame(current.mapId, current.difficulty);
  }, [startGame]);

  const campaignAfterResults = useCallback(() => {
    runActiveRef.current = false;
    endedRunRef.current = null;
    stateRef.current = null;
    setResults(null);
    setModal(null);
    setSelectedTowerId(null);
    setPlacementType(null);
    setActiveAbility(null);
    setAnnouncement(null);
    setScreen('campaign');
    forceTick();
  }, []);

  // Small diagnostic surface used by browser QA and useful when reporting bugs.
  // `finish` exists only to exercise the results/progression screens quickly in automated tests.
  useEffect(() => {
    // In production this branch is statically false and the bridge below is tree-shaken.
    if (!DEBUG_BRIDGE_ENABLED) return;
    const globalWindow = window as unknown as { __FROSTFALL__?: unknown };
    const debugApi = {
      getState: () => stateRef.current,
      getProgress: () => progressRef.current,
      getSavedRun: () => loadSavedRun(),
      startGame,
      finish: (outcome: RunOutcome) => {
        const current = stateRef.current;
        if (!current || !activePhase(current)) return false;
        if (outcome === 'victory') {
          current.wave = 20;
          current.phase = 'victory';
          current.endless = false;
          current.stats.wavesCleared = 20;
          current.enemies = [];
          current.spawnQueue = [];
          current.pendingStrikes = [];
        } else if (outcome === 'defeat') {
          current.phase = 'defeat';
          current.endless = false;
        } else {
          current.endless = true;
          current.phase = 'defeat';
        }
        finishRun(current);
        return true;
      },
    };
    globalWindow.__FROSTFALL__ = debugApi;
    return () => {
      delete globalWindow.__FROSTFALL__;
    };
  }, [startGame, finishRun]);

  // ---------------------------------------------------------------------------
  // Fixed-step game loop (visuals render themselves via requestAnimationFrame)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (screen !== 'game') return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let lastUi = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const current = stateRef.current;
      const rawDt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      if (!current || blockedRef.current || document.hidden || !activePhase(current)) return;

      acc += rawDt * SPEEDS[speedRef.current];
      let steps = 0;
      while (acc >= SIMULATION_STEP && steps < MAX_FRAME_STEPS) {
        engine.stepGame(current, SIMULATION_STEP);
        acc -= SIMULATION_STEP;
        steps += 1;
      }
      if (steps >= MAX_FRAME_STEPS) acc = 0;

      const events = engine.drainEvents(current);
      if (events.length > 0) {
        canvasRef.current?.pushEvents(events);
        try {
          audio.handleGameEvents(events);
        } catch {
          // Audio is optional.
        }
        eventHandlerRef.current(events, current);
      }

      if (now - lastUi >= 70) {
        lastUi = now;
        forceTick();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [screen]);

  // Autosave the current run while playing, and whenever the page is hidden.
  useEffect(() => {
    if (screen !== 'game') return;
    const persistHidden = () => {
      const current = stateRef.current;
      if (current && runActiveRef.current && activePhase(current)) saveRun(current);
    };
    const interval = window.setInterval(persistHidden, 3500);
    window.addEventListener('pagehide', persistHidden);
    const onVisibility = () => {
      if (document.hidden) persistHidden();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', persistHidden);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [screen]);

  // Banner auto-dismiss.
  useEffect(() => {
    if (!announcement) return;
    const id = window.setTimeout(
      () => setAnnouncement((current) => (current && current.key === announcement.key ? null : current)),
      announcement.isBoss ? 3400 : 2500,
    );
    return () => window.clearTimeout(id);
  }, [announcement]);

  // Clear a stale inspector selection if the tower is gone.
  useEffect(() => {
    if (screen !== 'game' || selectedTowerId == null) return;
    const current = stateRef.current;
    if (current && !current.towers.some((tower) => tower.id === selectedTowerId)) {
      setSelectedTowerId(null);
    }
  });

  // First-run coaching automatically completes when the player reaches the second wave.
  useEffect(() => {
    if (screen !== 'game' || progress.tutorialSeen) return;
    const current = stateRef.current;
    if (current && current.wave > 2) markTutorialSeen();
  }, [screen, progress.tutorialSeen, stateAtRender, markTutorialSeen]);

  // ---------------------------------------------------------------------------
  // Player actions
  // ---------------------------------------------------------------------------
  const openManual = useCallback(() => {
    modalReturnRef.current = modal === 'pause' ? 'pause' : modal === 'manual' || modal === 'settings' ? modalReturnRef.current : null;
    markManualSeen();
    setModal('manual');
  }, [modal, markManualSeen]);

  const openSettings = useCallback(() => {
    modalReturnRef.current = modal === 'pause' ? 'pause' : modal === 'manual' || modal === 'settings' ? modalReturnRef.current : null;
    setBackupNotice(null);
    setModal('settings');
  }, [modal]);

  const openPause = useCallback(() => {
    const current = stateRef.current;
    if (!current || !activePhase(current)) return;
    saveRun(current);
    setModal('pause');
  }, []);

  const resumeFromPause = useCallback(() => {
    setModal(null);
    modalReturnRef.current = null;
  }, []);

  const openSettingsFromTop = useCallback(() => {
    modalReturnRef.current = null;
    setBackupNotice(null);
    setModal('settings');
  }, []);

  // ---------------------------------------------------------------------------
  // Save-data export / import (local file, fully validated; confirmation before replace)
  // ---------------------------------------------------------------------------
  const handleExportData = useCallback(() => {
    try {
      const current = stateRef.current;
      if (current && runActiveRef.current && activePhase(current)) saveRun(current);
      const saved = loadSavedRunResult().value;
      const json = serializeBackup(progressRef.current, settings, saved);
      const stamp = new Date().toISOString().slice(0, 10);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `frostfall-backup-${stamp}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      setBackupNotice({
        tone: 'success',
        message: `Backup downloaded (frostfall-backup-${stamp}.json). It contains your campaign records, settings and current saved vigil. Keep it private if you share this device.`,
      });
    } catch {
      setBackupNotice({ tone: 'danger', message: 'The backup could not be created or downloaded. Nothing was changed.' });
    }
  }, [settings]);

  const handleImportFile = useCallback(async (file: File) => {
    setBackupNotice(null);
    if (file.size > 5_000_000) {
      setBackupNotice({ tone: 'danger', message: 'That file is too large to be a Frostfall backup. Nothing was changed.' });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      setBackupNotice({ tone: 'danger', message: 'The selected file could not be read. Nothing was changed.' });
      return;
    }
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      setBackupNotice({
        tone: 'danger',
        message: `Import failed: ${parsed.summary}. Nothing was changed — your current data is untouched.`,
      });
      return;
    }
    setPendingImport({ backup: parsed.value, summary: summarizeBackup(parsed.value) });
  }, []);

  const cancelImport = useCallback(() => {
    setPendingImport(null);
  }, []);

  const confirmImport = useCallback(() => {
    if (!pendingImport) return;
    const result = applyBackup(pendingImport.backup);
    if (!result.ok) {
      setPendingImport(null);
      setBackupNotice({
        tone: 'danger',
        message: `Import failed: ${result.error ?? 'the backup could not be applied'}. Nothing was changed.`,
      });
      return;
    }
    try {
      sessionStorage.setItem(
        'frostfall.importNotice.v1',
        result.preImportBackupSaved
          ? 'Backup imported. Campaign records, settings and saved vigil were replaced; an automatic copy of your previous local data was kept.'
          : 'Backup imported. Campaign records, settings and saved vigil were replaced.',
      );
    } catch {
      // The import still succeeded; only the transient success notice is skipped.
    }
    setPendingImport(null);
    window.location.reload();
  }, [pendingImport]);

  const confirmReset = useCallback(() => {
    const fresh = defaultProgress();
    changeProgress(fresh);
    clearSavedRun();
    setSavedRun(null);
    runActiveRef.current = false;
    endedRunRef.current = null;
    stateRef.current = null;
    setResults(null);
    setModal(null);
    modalReturnRef.current = null;
    setSelectedTowerId(null);
    setPlacementType(null);
    setActiveAbility(null);
    setAnnouncement(null);
    setToasts([]);
    setScreen('title');
    forceTick();
  }, [changeProgress]);

  const selectShop = useCallback((type: TowerType) => {
    const current = stateRef.current;
    if (!current || !activePhase(current)) return;
    if (placementType === type) {
      setPlacementType(null);
      return;
    }
    setSelectedTowerId(null);
    setActiveAbility(null);
    setPlacementType(type);
  }, [placementType]);

  const handleUpgrade = useCallback(
    (towerId: number, mastery?: MasteryId) => {
      const current = stateRef.current;
      if (!current) return;
      const result = engine.upgradeTower(current, towerId, mastery);
      if (!result.ok) {
        pushToast(result.error ?? 'That upgrade is not available.', 'danger');
        return;
      }
      forceTick();
    },
    [pushToast],
  );

  const handleSell = useCallback(
    (towerId: number) => {
      const current = stateRef.current;
      if (!current) return;
      const result = engine.sellTower(current, towerId);
      if (!result.ok) {
        pushToast(result.error ?? 'That tower cannot be sold right now.', 'danger');
        return;
      }
      setSelectedTowerId(null);
      pushToast(`Tower sold · +${result.refund ?? 0} gold returned`, 'gold');
      forceTick();
    },
    [pushToast],
  );

  const handleSetTargeting = useCallback(
    (towerId: number, mode: TargetingMode) => {
      const current = stateRef.current;
      if (!current) return;
      const result = engine.setTargeting(current, towerId, mode);
      if (!result.ok) {
        pushToast(result.error ?? 'That targeting order is unavailable.', 'danger');
        return;
      }
      forceTick();
    },
    [pushToast],
  );

  const handleCallWave = useCallback(() => {
    const current = stateRef.current;
    if (!current) return;
    const result = engine.startNextWave(current);
    if (!result.ok) {
      if (current.phase === 'combat') pushToast('The current wave is still on the road.', 'frost');
      else pushToast(result.error ?? 'The next wave cannot begin yet.', 'danger');
      return;
    }
    const bonus = result.bonus ?? 0;
    if (bonus > 0) pushToast(`Early call · +${bonus} gold`, 'gold');
    forceTick();
  }, [pushToast]);

  const handleActivateAbility = useCallback(
    (abilityId: AbilityId) => {
      const current = stateRef.current;
      if (!current || !activePhase(current)) return;
      const def = ABILITIES[abilityId];
      if (activeAbility === abilityId) {
        setActiveAbility(null);
        return;
      }
      if ((current.abilities[abilityId] ?? 0) > 0.05) {
        pushToast(`${def.name} is not ready yet.`, 'frost');
        return;
      }
      if (def.target === 'point') {
        setPlacementType(null);
        setSelectedTowerId(null);
        setActiveAbility(abilityId);
        return;
      }
      const result = engine.castAbility(current, abilityId);
      if (!result.ok) {
        pushToast(result.error ?? `${def.name} could not be cast.`, 'danger');
        return;
      }
      setActiveAbility(null);
      forceTick();
    },
    [activeAbility, pushToast],
  );

  const handleCancelMode = useCallback(() => {
    if (activeAbility) {
      setActiveAbility(null);
      return;
    }
    if (placementType) {
      setPlacementType(null);
      return;
    }
    if (selectedTowerId != null) setSelectedTowerId(null);
  }, [activeAbility, placementType, selectedTowerId]);

  const handleWorldClick = useCallback(
    (world: { x: number; y: number }, cell: { cx: number; cy: number }) => {
      const current = stateRef.current;
      if (!current || !activePhase(current)) return;

      if (activeAbility) {
        const def = ABILITIES[activeAbility];
        if (def.target === 'point') {
          const result = engine.castAbility(current, activeAbility, world.x, world.y);
          if (!result.ok) {
            pushToast(result.error ?? `${def.name} could not be cast there.`, 'danger');
            return;
          }
          setActiveAbility(null);
          forceTick();
        }
        return;
      }

      if (placementType) {
        const existing = engine.getTowerAtCell(current, cell.cx, cell.cy);
        if (existing) {
          setPlacementType(null);
          setSelectedTowerId(existing.id);
          return;
        }
        const result = engine.placeTower(current, placementType, cell.cx, cell.cy);
        if (!result.ok) {
          pushToast(result.error ?? 'That ground cannot hold a tower.', 'danger');
          return;
        }
        if (!shiftRef.current) setPlacementType(null);
        forceTick();
        return;
      }

      const hit = engine.getTowerAt(current, world.x, world.y) ?? engine.getTowerAtCell(current, cell.cx, cell.cy);
      setSelectedTowerId(hit ? hit.id : null);
    },
    [activeAbility, placementType, pushToast],
  );

  const upgradeSelectedByKey = useCallback(() => {
    const current = stateRef.current;
    if (!current || selectedTowerId == null) return;
    const tower = current.towers.find((entry) => entry.id === selectedTowerId);
    if (!tower) return;
    if (tower.level === 3) {
      pushToast('Choose one of the two masteries in the tower panel to complete this tower.', 'frost');
      return;
    }
    if (tower.level >= 4) return;
    handleUpgrade(tower.id);
  }, [selectedTowerId, handleUpgrade, pushToast]);

  const cycleTargetingSelected = useCallback(() => {
    const current = stateRef.current;
    if (!current || selectedTowerId == null) return;
    const tower = current.towers.find((entry) => entry.id === selectedTowerId);
    if (!tower) return;
    const index = TARGETING_CYCLE.indexOf(tower.targeting);
    const next = TARGETING_CYCLE[(index + 1) % TARGETING_CYCLE.length];
    handleSetTargeting(tower.id, next);
  }, [selectedTowerId, handleSetTargeting]);

  // ---------------------------------------------------------------------------
  // Keyboard shortcuts (ignored while a modal is open — modals manage Escape)
  // ---------------------------------------------------------------------------
  const hotkeyRef = useRef<(event: KeyboardEvent) => void>(() => {});
  hotkeyRef.current = (event: KeyboardEvent) => {
    if (event.defaultPrevented) return;
    if (event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target) {
      const tag = target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return;
    }
    if (screen !== 'game' || modal !== null) return;
    const current = stateRef.current;
    if (!current) return;
    const key = event.key;
    const lower = key.toLowerCase();

    if (event.code === 'Space') {
      event.preventDefault();
      if (activePhase(current) && current.phase === 'prep') handleCallWave();
      return;
    }
    if (key === 'Escape') {
      event.preventDefault();
      if (activeAbility) {
        setActiveAbility(null);
      } else if (placementType) {
        setPlacementType(null);
      } else if (selectedTowerId != null) {
        setSelectedTowerId(null);
      } else if (activePhase(current)) {
        openPause();
      }
      return;
    }
    if (lower === 'p') {
      event.preventDefault();
      if (activePhase(current)) openPause();
      return;
    }
    if (lower === 'm') {
      event.preventDefault();
      toggleMute();
      return;
    }
    if (lower === 'n') {
      event.preventDefault();
      if (current.phase === 'prep') handleCallWave();
      return;
    }
    if (!activePhase(current)) return;
    if (key >= '1' && key <= '6') {
      event.preventDefault();
      selectShop(TOWER_ORDER[Number(key) - 1]);
      return;
    }
    if (lower === 'q') {
      event.preventDefault();
      handleActivateAbility('nova');
      return;
    }
    if (lower === 'w') {
      event.preventDefault();
      handleActivateAbility('starfall');
      return;
    }
    if (lower === 'e') {
      event.preventDefault();
      handleActivateAbility('rally');
      return;
    }
    if (lower === 'u') {
      event.preventDefault();
      upgradeSelectedByKey();
      return;
    }
    if (lower === 'f') {
      event.preventDefault();
      cycleTargetingSelected();
      return;
    }
  };

  useEffect(() => {
    const listener = (event: KeyboardEvent) => hotkeyRef.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  const currentResults = results;
  const coachVisible =
    screen === 'game' &&
    st != null &&
    activePhase(st) &&
    !progress.tutorialSeen &&
    selectedTower == null;

  let coachStep = 0;
  if (st) {
    if (st.towers.length === 0) coachStep = placementType ? 1 : 0;
    else if (st.wave === 1 && st.phase === 'prep') coachStep = 2;
    else coachStep = 3;
  }

  let hintText = 'Press 1–6 to choose a blueprint · Q/W/E abilities · Space calls the wave · P pauses';
  let hintTone: 'normal' | 'danger' = 'normal';
  if (st) {
    if (st.phase === 'victory') hintText = 'The gate holds. The night is not yet over.';
    else if (st.phase === 'defeat') hintText = 'The gate has fallen.';
    else if (placementType) {
      hintText = `Placing ${TOWERS[placementType].name} — click open ground beside the road · right-click to cancel`;
    } else if (activeAbility) {
      hintText = `Aiming ${ABILITIES[activeAbility].name} — click the battlefield to unleash it · right-click to cancel`;
    } else if (st.enemies.some((enemy) => enemy.alive && ENEMIES[enemy.type].isBoss)) {
      hintText = 'A boss walks the road. Save Frost Nova and Starfall for its charge.';
      hintTone = 'danger';
    } else if (st.phase === 'prep') {
      hintText = 'Press 1–6 to build · select a tower to upgrade · Space calls the next wave';
    } else if (selectedTower) {
      hintText = `Targeting: ${TARGETING_LABEL[selectedTower.targeting]} · F cycles priority · U upgrades`;
    }
  }

  const showTitle = screen === 'title';
  const showCampaign = screen === 'campaign';
  const showGame = screen === 'game' && st != null && map != null;

  return (
    <div className={`ff-app ${settings.reducedMotion ? 'motion-reduced' : ''}`}>
      {recoveryNotices.length > 0 ? (
        <RecoveryBanner notices={recoveryNotices} onDismiss={() => setRecoveryNotices([])} />
      ) : null}
      {importNotice ? <ImportSuccessBanner message={importNotice} onDismiss={() => setImportNotice(null)} /> : null}
      {showTitle && (
        <TitleScreen
          savedRun={savedRun}
          progress={progress}
          reducedMotion={settings.reducedMotion}
          onContinue={() => continueRun(savedRun)}
          savedSummary={savedRun ? { mapId: savedRun.state.mapId, difficulty: savedRun.state.difficulty, wave: savedRun.state.wave, lives: savedRun.state.lives, maxLives: savedRun.state.maxLives, endless: savedRun.state.endless } : null}
          onNewVigil={() => setScreen('campaign')}
          onOpenManual={openManual}
          onOpenSettings={openSettings}
        />
      )}

      {showCampaign && (
        <CampaignScreen
          progress={progress}
          initialMapId={st?.mapId}
          reducedMotion={settings.reducedMotion}
          onStart={(mapId, difficulty) => startGame(mapId, difficulty)}
          onBack={() => setScreen('title')}
          onOpenManual={openManual}
          onOpenSettings={openSettings}
        />
      )}

      {showGame && (
        <Suspense
          fallback={
            <div className="ff-boot" role="status" aria-live="polite">
              <div className="ff-boot__sigil" aria-hidden="true" />
              Lighting the braziers…
            </div>
          }
        >
        <div className="ff-game">
          <TopBar
            state={st}
            map={map}
            paused={isPaused}
            muted={settings.muted}
            onPause={openPause}
            onOpenSettings={openSettingsFromTop}
            onExit={leaveToCampaign}
            onToggleSound={toggleSound}
          />
          <main className="ff-game__main">
            <section className="ff-game__stage" aria-label="Battlefield and commands">
              <div className="ff-game__board">
                <GameCanvas
                  ref={canvasRef}
                  state={st}
                  map={map}
                  selectedTowerId={selectedTowerId}
                  placementType={placementType}
                  activeAbility={activeAbility}
                  showDamageNumbers={settings.damageNumbers}
                  reducedMotion={settings.reducedMotion || !settings.screenShake}
                  onWorldClick={handleWorldClick}
                  onCancel={handleCancelMode}
                />
                <div className="ff-game__overlays">
                  <div className="ff-overlay-top">
                    <BossBar state={st} />
                  </div>
                  {coachVisible && (
                    <div className="ff-overlay-coach">
                      <CoachCard step={coachStep} onDismiss={markTutorialSeen} />
                    </div>
                  )}
                  <div className="ff-overlay-banner">
                    <WaveBanner wave={announcement?.wave ?? null} playKey={announcement?.key} />
                  </div>
                  <div className="ff-overlay-toasts">
                    <ToastStack toasts={toasts} onDismiss={dismissToast} />
                  </div>
                </div>
              </div>
              <div className="ff-game__deck">
                <div className="ff-game__deck-left">
                  <AbilityDock
                    state={st}
                    activeAbility={activeAbility}
                    onActivate={handleActivateAbility}
                    onCancelAim={() => setActiveAbility(null)}
                    disabled={!activePhase(st)}
                  />
                </div>
                <div className="ff-game__deck-right">
                  <DeckHint text={hintText} tone={hintTone} />
                  <SpeedControls
                    speed={speed}
                    onChange={setSpeed}
                    paused={isPaused}
                    onTogglePause={openPause}
                    disabled={!activePhase(st)}
                  />
                </div>
              </div>
              <NightChronicle state={st} />
            </section>
            <aside className="ff-game__sidebar" aria-label="Tower forge and watch report">
              <GameSidebar
                state={st}
                placingType={placementType}
                selectedTower={selectedTower}
                selectedTowerStats={selectedStats}
                onSelectTowerType={selectShop}
                onUpgrade={handleUpgrade}
                onSell={handleSell}
                onSetTargeting={handleSetTargeting}
                onCloseInspector={() => setSelectedTowerId(null)}
                onCallWave={handleCallWave}
                shopDisabled={!activePhase(st)}
                inspectorDisabled={!activePhase(st)}
              />
            </aside>
          </main>
        </div>
        </Suspense>
      )}

      {modal === 'manual' && (
        <ManualModal
          onClose={closeTransientModal}
          wave={st?.wave}
          reducedMotion={settings.reducedMotion}
          onOpenSettings={openSettings}
        />
      )}

      {modal === 'settings' && (
        <SettingsModal
          settings={settings}
          onChange={updateSettings}
          onClose={closeTransientModal}
          onResetProgress={confirmReset}
          onExportData={handleExportData}
          onImportData={(file) => {
            void handleImportFile(file);
          }}
          backupNotice={backupNotice}
          reducedMotion={settings.reducedMotion}
        />
      )}

      {modal === 'pause' && showGame && (
        <PauseModal
          mapId={st.mapId}
          difficulty={st.difficulty}
          wave={st.wave}
          lives={st.lives}
          maxLives={st.maxLives}
          gold={st.gold}
          towers={st.towers.length}
          score={Math.round(st.stats.score)}
          elapsedSeconds={st.time}
          onResume={resumeFromPause}
          onOpenManual={openManual}
          onOpenSettings={openSettings}
          onRestart={() => startGame(st.mapId, st.difficulty)}
          onAbandon={abandonRun}
        />
      )}

      {modal === 'results' && currentResults && (
        <ResultsModal
          outcome={currentResults.outcome}
          mapId={currentResults.state.mapId}
          difficulty={currentResults.state.difficulty}
          score={Math.round(currentResults.state.stats.score)}
          stats={currentResults.state.stats}
          wave={currentResults.state.wave}
          lives={currentResults.state.lives}
          maxLives={currentResults.state.maxLives}
          grade={currentResults.grade}
          newBest={currentResults.newBestScore || currentResults.newBestWave || currentResults.newEndlessBest}
          newEndlessBest={currentResults.newEndlessBest}
          endlessBest={progress.maps[currentResults.state.mapId]?.endlessBest ?? 0}
          unlockedMapName={currentResults.unlockedMap ? MAPS[currentResults.unlockedMap].name : null}
          onContinueEndless={currentResults.outcome === 'victory' ? handleContinueEndless : undefined}
          onRetry={retryRun}
          onCampaign={campaignAfterResults}
        />
      )}

      {pendingImport ? (
        <ImportConfirmDialog
          backup={pendingImport.backup}
          summary={pendingImport.summary}
          onConfirm={confirmImport}
          onCancel={cancelImport}
        />
      ) : null}
    </div>
  );
}
