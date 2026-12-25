# Frostfall — Screens Integration Notes

_Owner: screens agent (task-3). Files: `src/ui/screens.tsx`, `src/ui/screens.css`, `src/ui/menu-art.tsx`, `src/ui/menu-manual.tsx`, this document._

Covers the complete non-gameplay UI: **TitleScreen**, **CampaignScreen**, **ManualModal**, **SettingsModal**,
**PauseModal**, **ResultsModal** and the shared **ConfirmDialog** (used internally for reset / restart / abandon and
exported for reuse). `screens.tsx` imports its own CSS, so App only needs to render the components:

```tsx
import {
  TitleScreen, CampaignScreen, ManualModal, SettingsModal, PauseModal, ResultsModal,
} from './ui/screens';
```

`App.tsx` is already wired against this contract and `npx tsc --noEmit -p tsconfig.app.json` passes clean.

---

## 1. Exports

From `src/ui/screens.tsx`:

| Export | Kind | Notes |
| --- | --- | --- |
| `TitleScreen` | component | Full-screen title menu with living citadel backdrop |
| `CampaignScreen` | component | Pass cards + trial selector + Begin Vigil |
| `ManualModal` | component | Tabbed field guide (six chapters) |
| `SettingsModal` | component | Sound, comfort, reset-progress |
| `PauseModal` | component | Resume / manual / settings / restart / abandon |
| `ResultsModal` | component | Victory / defeat / endless-run summary |
| `ConfirmDialog` | component | Generic destructive-confirm dialog (used internally; optional for reuse) |
| `FROSTFALL_HOTKEYS` | const | Hotkey map mirrored by the Field Manual and App |
| `TitleScreenProps`, `CampaignScreenProps`, `ManualModalProps`, `SettingsModalProps`, `PauseModalProps`, `ResultsModalProps`, `ConfirmDialogProps` | types | Prop interfaces |
| `TitleSavedSummary`, `ResultsOutcome` (`'victory' \| 'defeat' \| 'endless'`) | types | Helper unions |
| `MANUAL_TABS`, `ManualTabId` | re-export | From `menu-manual.tsx` |
| `CitadelScene`, `FrostSigil`, `Snowfall`, `MapMiniature`, `TowerGlyph`, `EnemyGlyph`, `AbilityGlyph`, `GradeSeal` | re-export | Original art (from `menu-art.tsx`); optional for other screens |
| `CitadelSceneProps`, `SceneVariant`, `SceneMood`, `SealTone` | re-export | Art types |

`menu-manual.tsx` exports `ManualContent` (the chapter switchboard), `MANUAL_TABS`, `ManualTabId`.
`menu-art.tsx` contains all illustration code; it uses no external images, fonts (beyond the already-installed
`@fontsource/cinzel` + `@fontsource/manrope`) or network requests.

---

## 2. Component contracts

All types are structural, so the storage types from `src/state/storage.ts` (`Progress`, `Settings`, `SavedRun`,
`GameStats` from `game/types.ts`) can be passed directly.

### 2.1 `TitleScreen`

```ts
interface TitleScreenProps {
  savedRun?: SavedRun | null;
  savedSummary?: TitleSavedSummary | null;   // { mapId; difficulty; wave; lives?; maxLives?; endless? }
  progress?: Progress | null;
  reducedMotion?: boolean;
  onContinue?: () => void;
  onNewVigil: () => void;
  onOpenManual?: () => void;
  onOpenSettings?: () => void;
}
```

- `savedRun` (or the lighter `savedSummary`) + `onContinue` → the gold primary button becomes **Continue Vigil**
  with `Map · Wave N · Trial` meta; **New Vigil** becomes a ghost button. Without a save, **New Vigil** is the gold primary.
- `progress` drives the chronicle strip: passes held (x / 3), highest score, endless best wave; otherwise a first-run line.
- `onOpenManual` renders **How to Play**, `onOpenSettings` renders **Settings** (quiet two-up row). Both are hidden if omitted.
- `reducedMotion` sets `data-reduced-motion="true"` on the root: CSS animations/transitions are neutralised and snow/embers hidden.
- Footer credits (always rendered):
  "Inspired by the classic Warcraft III custom tower-defense maps." /
  "An original game — not affiliated with Blizzard Entertainment. All Frostfall art and writing are original."
- Pressing `Escape` on the title does nothing.

### 2.2 `CampaignScreen`

```ts
interface CampaignScreenProps {
  progress: Progress;                                  // required
  onStart: (mapId: MapId, difficulty: DifficultyId) => void;
  onBack: () => void;
  onOpenManual?: () => void;
  onOpenSettings?: () => void;
  reducedMotion?: boolean;
  initialMapId?: MapId;          // uncontrolled initial selection (read on mount)
  initialDifficulty?: DifficultyId; // default 'warden'
  // Optional controlled mode: pass value + callback together.
  mapId?: MapId;        onMapChange?: (mapId: MapId) => void;
  difficulty?: DifficultyId; onDifficultyChange?: (d: DifficultyId) => void;
}
```

- **Uncontrolled by default.** Initial map = first unlocked, uncleared pass; else last unlocked pass; else Frostgate.
  `initialMapId` / `initialDifficulty` are only read at mount; to force a change while mounted, use the controlled
  `mapId` + `onMapChange` / `difficulty` + `onDifficultyChange` pair (or remount with a `key`).
- Three map cards from `MAP_ORDER` / `MAPS`: live miniature built from `map.terrain` + `getPathPreview(map.id)`, numeral,
  biome label, difficulty label + tier pips, best score **for the selected trial**, and Gate Held badge when cleared.
- Locked cards stay focusable/selectable so the player can read them: sealed overlay shows the unlock requirement
  ("Clear {previous pass} to unseal"); selecting one disables the CTA (label "Pass Sealed") and shows the reason.
  Unlock rule matches storage: previous pass cleared on **any** trial (`isMapUnlocked` / `bestScoreFor`).
- Difficulty selector is a `role="radiogroup"` with three `role="radio"` buttons: click or `←/→/↑/↓/Home/End`
  (roving tabindex). The selected trial description and modifier chips update immediately; card best scores and
  "Held on {trial}" indicators reflect the selected trial.
- **Begin Vigil** calls `onStart(selectedMapId, difficulty)` only when the selected pass is unlocked.
- `Escape` → `onBack()` only while no Frostfall modal layer is open (a document-capture modal handler stops
  propagation anyway, plus a `modalStack` guard).
- Header has **Back** (`onBack`), Field Manual and Settings access when callbacks are supplied.

### 2.3 `ManualModal`

```ts
type ManualTabId = 'basics' | 'controls' | 'towers' | 'bestiary' | 'abilities' | 'progression';

interface ManualModalProps {
  onClose: () => void;
  initialTab?: ManualTabId;   // default 'basics'
  wave?: number;              // when opened over a run, adds "At wave N" ability numbers
  reducedMotion?: boolean;
  onOpenSettings?: () => void; // renders an inline "Open sound & comfort settings" button on the Basics tab
}
```

- Chapters: **The Watch** (`basics`), **Controls & Hotkeys** (`controls`), **Towers** (`towers`),
  **Enemies & Bosses** (`bestiary`), **Abilities** (`abilities`), **Progression** (`progression`).
- All content is generated from live data (`TOWERS`, `ENEMIES`, `ABILITIES`, `MAPS`, `DIFFICULTIES`) so the manual
  cannot drift from balance. Towers lists family, school, cost, tier-1 stats, both mastery forks + hints/costs;
  bestiary lists armour/ward/resist traits, healer/regen/enrage/summon behaviour and leak values; abilities list
  cooldowns and damage scaling (with a current-wave value when `wave` is passed); progression lists maps, trials,
  score sources and Endless rules.
- Sidebar is a vertical `role="tablist"` (`aria-orientation="vertical"`); tabs support `↑/↓/←/→/Home/End` with roving
  tabindex; the content pane is a labelled `role="tabpanel"` with `tabIndex={0}` so `PageDown`/arrows/scroll wheel
  scroll it. Changing the tab resets scroll to the top.
- At ≤900px the sidebar becomes a wrapping tab strip above the content.
- `Escape` or backdrop click → `onClose()`. Close button labelled "Close field manual".

### 2.4 `SettingsModal`

```ts
interface SettingsModalProps {
  settings: Settings;                       // { musicVolume, sfxVolume, muted, reducedMotion, damageNumbers, screenShake }
  onChange: (patch: Partial<Settings>) => void;
  onClose: () => void;
  onResetProgress?: () => void;             // called after the internal confirm; disabled if omitted
  reducedMotion?: boolean;
}
```

- Controlled component: every change emits a patch immediately (`musicVolume` / `sfxVolume` are 0–100 integers).
  Sliders are native `<input type="range">` with visible labels, keyboard support and a live `<output>`.
- Mute is a `role="switch"` (`aria-checked`), plus a status note; sliders remain adjustable while muted (levels are
  remembered). Comfort switches: reduced motion, damage numbers, screen shake — each a labelled `role="switch"`
  with a description; colour is never the only cue (state text + thumb position + `aria-checked`).
- **Reset progress is two-step inside the modal**: "Reset progress…" → `ConfirmDialog` (**Erase all progress?**,
  focus starts on **Keep my records**; Esc/backdrop/Cancel dismiss only this layer) → **Erase everything** calls
  `onResetProgress()` and closes the confirm. App currently passes `onResetProgress={confirmReset}` directly, so
  there is exactly one confirmation. (If a skip-confirm mode is ever needed, add a prop; none exists today.)
- `Done`, close X, backdrop click and `Escape` all call `onClose()`.
- App's `ConfirmDialog` note: `confirm-reset` path / `ResetConfirmDialog` is no longer needed.

### 2.5 `PauseModal`

```ts
interface PauseModalProps {
  mapId: MapId;
  difficulty: DifficultyId;
  wave: number;
  lives: number;
  maxLives: number;
  gold: number;
  towers?: number;
  score?: number;
  elapsedSeconds?: number;
  endless?: boolean;         // default: wave > 20
  reducedMotion?: boolean;
  onResume: () => void;
  onOpenManual?: () => void;
  onOpenSettings?: () => void;
  onRestart: () => void;
  onAbandon: () => void;
}
```

- Shows pass numeral/name, trial, wave progress bar ("Wave N of 20", or Endless note when `endless`/wave > 20), and
  a compact stat grid (wave, lives, gold, towers, elapsed, score — optional items shown only when passed).
- Actions: **Resume Vigil** (primary; `Esc` hint), Field Manual, Settings (rendered when callbacks supplied), then
  quiet **Restart Vigil** / **Abandon to Campaign**.
- **Restart and Abandon open an internal `ConfirmDialog` first** ("Restart this vigil?" / "Abandon the vigil?",
  "Keep playing" focused). `onRestart` / `onAbandon` fire only after confirmation. `Escape` while a confirm is open
  cancels only the confirm.
- `Escape`, backdrop click and the close X all call `onResume()`. (Opening Manual/Settings from Pause is the parent's
  job: close Pause, open the other modal, then return to Pause on its close — App's `modalReturnRef` does this.)

### 2.6 `ResultsModal`

```ts
type ResultsOutcome = 'victory' | 'defeat' | 'endless';

interface ResultsModalProps {
  outcome: ResultsOutcome;
  mapId: MapId;
  difficulty: DifficultyId;
  score: number;
  stats: GameStats;                 // enemiesKilled, bossesSlain, leaks, livesLost, goldEarned, goldSpent,
                                    // damageDealt, towersBuilt, wavesCleared, score
  wave: number;
  lives: number;
  maxLives: number;
  grade?: string;                   // computed by lead; shown as the seal mark
  newBest?: boolean;
  newEndlessBest?: boolean;
  endlessBest?: number;
  unlockedMapName?: string | null;
  onContinueEndless?: () => void;   // victory only; button rendered only for victory + callback
  onRetry: () => void;
  onCampaign: () => void;
  reducedMotion?: boolean;
}
```

- Outcome copy/theme (tone: seal, title gradient, backdrop veil):
  - `victory` → kicker **Victory**, title **The Gate Holds**, gold seal, warm dawn veil.
  - `defeat` → **Defeat**, title **The Light Falls**, silver seal, crimson/steel veil.
  - `endless` → **Endless Night**, title **The Vigil Ends**, violet seal; narrative counts nights beyond the twentieth.
- Layout: sigil + kicker/eyebrow + outcome title + map/trial meta + narrative; verdict strip with the `GradeSeal`
  medallion ("Mark of the Watch · Grade X") and final score; optional badges (**New best score**, **New endless
  record · Wave N**, **New pass unsealed — {name}**); six stat tiles (wave reached, lives kept, enemies slain, bosses
  felled, towers raised, gold earned); fine print (damage dealt, leaks, waves cleared); actions.
- Actions: victory with `onContinueEndless` → **Continue into Endless** (gold primary), **Retry the Vigil**,
  **Return to Campaign**; otherwise **Retry the Vigil** is primary (+ **Return to Campaign**). Labels contain
  "Continue into Endless", "Retry", "Campaign" for text selectors.
- `Escape` → `onCampaign()` (documented shortcut); backdrop click does **not** dismiss; there is no close X.
- If `grade` is omitted, a local fallback estimate is used (victory: S ≥ 95% lives / Nightmare ≥ 80%, A ≥ 65%,
  B ≥ 30%, else C; endless: S ≥ 42 / A ≥ 32 / B ≥ 24 waves cleared; defeat: A ≥ 19 / B ≥ 12 waves cleared, else C).
  Lead should pass its own grade; fallback exists only for resilience. (Lead currently passes `'—'` on defeat/endless.)

### 2.7 `ConfirmDialog` (optional reuse)

```ts
interface ConfirmDialogProps {
  title: string;
  message: ReactNode;
  confirmLabel?: string;   // default 'Confirm'
  cancelLabel?: string;    // default 'Cancel'
  tone?: 'danger' | 'default';               // default 'danger'
  icon?: 'warning' | 'restart' | 'trash' | 'abandon'; // default 'warning'
  reducedMotion?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}
```

- Always rendered while mounted (no `open` prop). Rendered through a portal on its own modal layer.
- `role="alertdialog"`, `aria-modal`, labelled + described; focus starts on **Cancel**; `Escape`/backdrop/Cancel →
  `onCancel`; `onConfirm` fires on the confirm button. Because it stacks above the parent dialog, only the confirm
  responds to Escape/Tab; closing it returns focus to the opener inside the parent layer.

---

## 3. Shared modal behaviour

All modals (Manual, Settings, Pause, Confirm; Results uses the same layer hook) share one small stack implementation:

- **Portal to `document.body`** with `position: fixed` overlay; `role="dialog"` (Confirm: `alertdialog`),
  `aria-modal="true"`, `aria-labelledby` → heading, `aria-describedby` where useful.
- **Focus trap**: on open, focus moves to the layer's initial element (its panel, or Cancel for Confirm); `Tab`/`Shift+Tab`
  cycle only through visible, enabled controls inside the top layer. Focus never leaves the top layer via keyboard.
- **Escape stack**: only the topmost layer responds to `Escape`; the handler uses document capture +
  `preventDefault` + `stopPropagation`, so App's window-level hotkeys (and CampaignScreen's `Esc → onBack`) do not
  also fire. Behaviour: Manual/Settings → `onClose`; Pause → `onResume`; Confirm → `onCancel`; Results → `onCampaign`.
- **Backdrop click** closes Manual/Settings/Pause/Confirm (primary button only, and only when the press starts on
  the backdrop, not a drag from inside the panel). Results does not close on backdrop click.
- **Body scroll lock** while any layer is open (reference-counted; restores previous inline overflow).
- **Focus restore**: opener element receives focus on close. If the opener was unmounted during a modal swap (e.g.
  Pause → Manual), focus is not stolen from the new layer; closing a nested Confirm returns focus to its trigger in
  the parent layer. When a layer closes to an empty stack and the opener is gone, focus falls back to the browser
  (no crash).
- **Scroll**: overlay scrolls if the viewport is too short; Manual/Settings panels have a fixed max height with an
  internal scroll area; header/footer stay put. Results scrolls as one column with content vertically centred when
  it fits (`margin:auto` in a flex column) and top-aligned when it overflows.
- **Reduced motion**: `data-reduced-motion="true"` is set on page roots, overlays and the scene; app-setting and the
  OS `prefers-reduced-motion` media query both switch animations/transitions off. Snow/embers are hidden.
- **Scrollbars**: styled by base.css; `.ff-manual-scroll` / `.ff-settings-body` use `scrollbar-gutter: stable`.

### Keyboard map (mirrored in the Field Manual and App)

| Input | Action |
| --- | --- |
| `1`–`6` | Choose tower blueprint (App) |
| `Q` / `W` / `E` | Frost Nova / Starfall / Rally the North (App) |
| `Space` or `N` | Call next wave (App) |
| `P` | Pause / resume (App) |
| `M` | Toggle mute (App) |
| `Esc` (game) | Cancel aiming/placement/selection, else pause (App) |
| `Left click` / `Right click` (game) | Select/place/aim; cancel placement/aiming/selection (App) |
| `Tab` / `Shift+Tab` | Move focus through modal controls (screens) |
| `↑ ↓ ← →`, `Home`, `End` | Manual chapter tabs; Campaign difficulty radios (screens) |
| `Enter` / `Space` | Activate focused button / switch (native) |
| `Esc` | Close modal; Pause = resume; Results = campaign; Confirm = cancel; Campaign = back (screens) |

`U` (upgrade) and `F` (cycle targeting) are intentionally not documented in the manual (optional extras in App).

---

## 4. Styling, art & tokens

- **Tokens**: everything is built from `src/styles/base.css` variables (`--ink-*`, `--frost-*`, `--gold-*`,
  `--ember-*`, `--jade-*`, `--danger-*`, `--violet-*`, font + easing vars). No new global tokens are defined; no base
  or App/HUD/render/game files were touched.
- **CSS namespaces**: `ff-title-*`, `ff-campaign-*`, `ff-modal-*`, `ff-manual-*`, `ff-settings-*`, `ff-results-*`.
  Keyframes are all `ff-*`. Art helpers use `ff-title-sigil`, `ff-title-scene`, `ff-title-snow` (shared by
  title/campaign/results).
- **Original art** (`menu-art.tsx`, all hand-authored SVG/CSS, `aria-hidden`):
  - `CitadelScene` (fixed, full-viewport): deep night gradient sky, 128 deterministic stars (some twinkling), a large
    frosted moon with halo, three drifting aurora ribbons with ray curtains + blur, three mountain ridges with
    hand-built snow caps, a great keep with gothic spire, roof snow, lancet windows, banners, beacon, flag, two
    flanking towers, two turrets, gatehouse buttresses with warm gate glow, portcullis, wall torches, causeway with
    three lanterns, embers, cliffs with a frozen ribbon of water, foreground snowdrifts + pines, drifting mist, and
    two snowfall layers. `data-variant` (`title`/`campaign`/`results`) and `data-mood`
    (`victory`/`defeat`/`endless`) grade it; `data-reduced-motion` freezes/hides motion.
  - `FrostSigil`: the snowflake-on-compass-ward brand mark.
  - `MapMiniature`: per-map top-down miniature generated from `map.terrain` (pines, rocks, frozen water), snow specks,
    the route from `getPathPreview`, entrance ring, gate marker, watch-post pins, biome palette + map accent glow.
  - `TowerGlyph` (6), `EnemyGlyph` (10), `AbilityGlyph` (3), `GradeSeal` (compass-star medallion with 48 ticks).
  - Embers/flag/mist/beacon/window-flicker/aurora drift/snow are CSS keyframes; title wordmark has a gold/frost
    gradient clip + slow sheen sweep; entrance rises are staggered.
- **Screens**: title uses a left-aligned cinematic copy column over the right-weighted illustration; campaign uses
  three "pass plates" over the dimmed scene + an engraved "council" panel (brief · trials · launch); manual is a
  codex-style sidebar + scrollable chapters; results is a centred full-screen scene with seal/score verdict strip.
- **Responsive**: tuned for 1440×900, 1280×720, 1024×768. Breakpoints: title ≤820 / ≤520 (and short-height ≤760);
  campaign ≤1180 (compact council), ≤900 (stacked cards), ≤560; manual ≤1060 (single-column controls/abilities),
  ≤900 (wrapping top tab strip), ≤760 (single-column grids); results ≤860 (3-col stats), ≤640 (stacked verdict),
  ≤480 (2-col stats); settings ≤560 (wrapping reset row).
- **Reduced motion**: `[data-reduced-motion='true']` neutralises animations/transitions, hides snow/embers/flag and
  leaves content fully visible. `@media (prefers-reduced-motion: reduce)` is handled globally in base.css.
- **No external images/assets**; no copyrighted names/art beyond the required credit lines. Fonts are the installed
  @fontsource Cinzel/Manrope weights already imported in `main.tsx`.

---

## 5. Campaign selection reference

- Initial map: first pass that is **unlocked and not cleared on any trial**, otherwise the last unlocked pass,
  otherwise Frostgate. Initial trial: `initialDifficulty ?? 'warden'`.
- Unlock: pass N unlocks when pass N-1 is cleared on any trial (`isMapUnlocked`); best score is per-trial
  (`bestScoreFor`); Gate Held badge = cleared on any trial; "Held on {trial}" when not cleared on the selected trial.
- Locked passes remain selectable (for inspection). The CTA is disabled and reads "Pass Sealed" with a live
  note naming the prerequisite pass; entering is also guarded in the click handler.
- Controlled mode: `mapId` + `onMapChange`, `difficulty` + `onDifficultyChange`; pass both of a pair if used.

---

## 6. QA evidence (screens agent)

Harness: dedicated Vite preview (`tmp-screens-preview`, deleted after QA) + Playwright-Core with system Chrome
(1440×900, 1280×720, 1024×768; short 1024×600, 1280×600, 1440×560, 1440×700, 900×700, 768×900).

- **TypeScript**: `npx tsc --noEmit -p tsconfig.app.json` → clean (full App integration). Isolated strict check of
  `screens.tsx` + `menu-manual.tsx` + `menu-art.tsx` → clean.
- **Layout/geometry audit** (all 16 states × 3 target sizes): 0 issues — no horizontal document overflow, no clipped
  nowrap text, no overlapping sections, page fits at 1440×900 / 1280×720 / 1024×768 (campaign fits at all three:
  e.g. 1024×768 header 15–73, cards 162–445, council 457–638, footer 728–757; 1440×900 18–87 / 177–537 / 552–767 /
  858–887); modals fit viewport (manual 1180×800 @1440, 983×734 @1024; settings 620×710/685; pause 540×464/447);
  results centred (inner 731 high @900 → y 85; 590 @720 → y 66; 646 @768 → y 62) and scrollable when shorter.
- **Short-viewport/responsive audit** (8 states × 6 sizes): all pass — modal panels remain inside the viewport,
  manual/settings scrollers reach their last content, title/campaign pages scroll to footer + CTA via the document,
  results starts at the top when overflowing, no horizontal spill; at ≤900 manual tabs wrap instead of overflowing.
- **Interaction suite**: **99/99 checks passed** on the isolated preview:
  - title (empty + save): primary/ghost hierarchy, Continue meta, chronicle, credits, How to Play → manual;
  - campaign: initial selection, locked pass + reason + disabled CTA, trial radio keyboard (arrows, roving tabindex),
    selection persistence, Begin → `onStart(map, difficulty)`, Esc → title;
  - manual: dialog semantics, initial focus, tab arrow/Home/End, six tower cards, Tab/Shift+Tab trap, PageDown
    scroll, Esc close + focus restored to opener;
  - settings: range keyboard/fill/output, mute switch + note, reduced-motion switch applies layer attribute, reset
    confirm (`alertdialog`, Cancel focused), Esc cancels only confirm + focus returns to trigger, backdrop close,
    confirm reset, Done/Esc close;
  - pause: summary, Restart/Abandon internal confirms, Esc cancels confirm only, Keep playing, Field Manual/Settings
    round-trips, Esc resume, confirm restart calls `onRestart`; close X labelled "Resume vigil";
  - results (victory/defeat/endless): titles, score format, seals, new-best/unlock/endless badges, 6 stat tiles,
    primary/secondary actions, dialog semantics, initial focus + Tab trap, Continue/Retry/Campaign callbacks,
    Esc → campaign;
  - reduced motion (`?motion=reduce`): root attribute, animation ≈ 0, snow hidden, content visible.
- **Contrast audit** (heuristic: CSS text colour composited over local luminance of rendered pixels): 0 failures on
  title, campaign, manual, settings, pause, results after fixes (bumped tiny labels/body sizes; results meta white
  with shadow after lightening the results veil). Reported items on modal screenshots for title buttons underneath
  the blurred backdrop are not user-facing. No automated axe-core run (not installed); semantics/focus verified above.
- **Integrated App smoke pass** (real `App.tsx` on Vite): title renders (matches preview), How to Play → manual → Esc
  → title, Settings → reset internal confirm → erased (single confirm after lead's wiring fix), New Vigil → campaign
  → Frostgate selected → Begin Vigil → game screen, `P` pauses, Settings from pause → Esc returns to pause, Manual
  from pause → Esc returns to pause, Restart confirm → Esc cancels → Resume → game, Esc idle re-opens pause; no page
  errors (only a transient favicon/resource 404 during the first run; a fresh load reported no non-OK responses).

Screenshots from these runs were kept only in the temporary QA folder and removed with it; the game is unchanged.

---

## 7. Caveats / notes for future work

- **`onResetProgress` contract**: called only after SettingsModal's internal ConfirmDialog. Do not route it to
  another confirmation. App now passes `confirmReset` directly (single confirm). The lead's old `confirm-reset`
  modal path / `ResetConfirmDialog` is unused.
- **Pause ↔ Manual/Settings**: parent closes Pause and opens the other modal; on close the parent returns to Pause.
  Focus lands on the newly opened layer's panel; the Field Manual button that opened it no longer exists at close
  time, so focus cannot return to that exact button (normal for a modal swap). Title/campaign openers stay mounted
  and regain focus on close.
- **Results**: `Escape` maps to `onCampaign`; backdrop click is intentionally inert; no close X. If App wants a
  different close policy, drive it through `onCampaign` only.
- **`grade`**: lead computed grades are authoritative; the local fallback only exists if `grade` is undefined/blank.
  `'—'` (lead's defeat/endless mark) is rendered as-is (2-char fallback sizing is fine).
- **`CampaignScreen` initial props** are mount-only unless controlled props are used.
- **`PauseModal.endless`** defaults to `wave > 20`; pass `endless={state.endless}` to be explicit.
- **What was not tested**: Firefox/Safari (Chromium-only QA), real touch devices, screen readers (semantics verified
  programmatically), automated axe-core, and full visual review by a sighted reviewer (this agent cannot view images;
  QA used DOM geometry, rendered-pixel luminance/contrast analysis and Playwright automation). `backdrop-filter`,
  `color-mix`, `background-clip: text` and `100dvh` require a modern browser (current Chrome/Edge/Safari/Firefox).
- **Reference to unused fallback files**: `src/ui/screens-lead.tsx` / `screens-lead.css` were the lead's temporary
  parallel fallback; App imports the primary `screens.tsx` set. They are not owned or maintained here; remove when
  convenient.
- **Hotkey copy** must stay in sync with App: `FROSTFALL_HOTKEYS` in `screens.tsx` and the Controls chapter in
  `menu-manual.tsx` both reflect the implemented set (1–6, Q/W/E, Space/N, P, Esc, M; U/F intentionally omitted).

---

## 8. File map

| File | Contents |
| --- | --- |
| `src/ui/screens.tsx` | Components, prop types, modal stack/focus trap, formatting helpers, `FROSTFALL_HOTKEYS`, re-exports |
| `src/ui/screens.css` | All screen/modal/scene styling, keyframes, responsive + reduced-motion rules |
| `src/ui/menu-art.tsx` | `FrostSigil`, `Snowfall`, `CitadelScene`, `MapMiniature`, `TowerGlyph`, `EnemyGlyph`, `AbilityGlyph`, `GradeSeal` |
| `src/ui/menu-manual.tsx` | `MANUAL_TABS`, `ManualContent`, all six Field Manual chapters (data-driven) |
| `docs/SCREENS_NOTES.md` | This contract + QA notes |
