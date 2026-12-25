# In-Game HUD Notes

`src/ui/hud.tsx` holds the in-game interface; `src/ui/sigils.tsx` holds the bespoke SVG tower/enemy/ability sigils.
`src/ui/hud.css` is self-contained and imported by `hud.tsx`; `src/ui/extras.tsx` adds the lead-owned Tempo selector,
first-watch coach card and deck hint, and `src/ui/chronicle.tsx` adds the Long Night campaign rail.

## Current components & props

```ts
TopBar({ state, map, paused?, muted?, onPause?, onOpenSettings?, onToggleSound?, onSettings?, onExit?, className? })
TowerShop({ gold, selected, onSelect(type), disabled?, disabledReason?, className? })
TowerInspector({ tower, stats?, gold, onUpgrade?(id, mastery?), onSell?(id), onSetTargeting?(id, mode), onClose?, sellValue?, disabled?, className? })
WaveIntel({ state, onCallWave?, callWaveDisabled?, className? })
AbilityDock({ state, activeAbility?, onActivate(id), onCancelAim?, disabled?, className? })
BossBar({ state, boss?, className? })
WaveBanner({ wave: number | null, playKey?, className? })
ToastStack({ toasts: HudToast[], onDismiss?(id), order?, maxVisible?, className? })
GameSidebar({ state, placingType, selectedTower, selectedTowerStats?, onSelectTowerType, onUpgrade?, onSell?, onSetTargeting?, onCloseInspector?, onCallWave?, callWaveDisabled?, shopDisabled?, shopDisabledReason?, inspectorDisabled?, className? })
TutorialHint(...)  // optional helper, lead uses its own CoachCard for this build
```

`src/App.tsx` renders `TopBar`, then a two-column layout with `GameCanvas` + `.ff-game__deck`
(`AbilityDock` + `DeckHint` + `SpeedControls`) + `NightChronicle`, and a sidebar containing `GameSidebar`
(`TowerInspector` replaces `TowerShop` while a tower is selected; `WaveIntel` sits below). Overlays inside the board are
`BossBar` (top centre), `CoachCard` (top left on first run), `WaveBanner` (centre) and `ToastStack` (bottom right).

## Behaviour

- **Shop**: six custom sigil cards with role, cost, hotkey number, affordability and selected state. Unaffordable cards
  remain clickable so the lead can show an explanatory toast; the lead disables only when the run is over.
- **Inspector**: level pips, current tier/mastery name, role, lore/description, effective stats (with buff and Rally
  indicators), upgrade preview with deltas, two mastery choice cards at tier III, targeting priorities, tower record,
  sell button with refund. Upgrade starts from level 1→2→3; at level 3 choosing a mastery returns level 4.
- **Wave Intel**: upcoming/current wave, enemy composition chips with trait flags (boss/armor/ward/slow resist/heal),
  boss mechanics hints, watch advice, prep countdown and early-call bonus button; switches to "Wave in progress" in
  combat and handles victory/defeat/endless.
- **Ability Dock**: Q/W/E icons with cooldown sweeps and remaining seconds, ready/aiming states, current-wave damage
  tooltips and a cancel-aim control. Clicking a point-target ability enters aim mode; the lead calls the engine on the
  next battlefield click. Rally is instant.
- **Boss Bar**: derives the living boss; shows name/epithet, segmented health and enrage/summon hints. Hidden otherwise.
- **Wave Banner**: cinematic title card for each wave (`playKey` triggers replay; the lead clears it after ~2.5 s, or
  ~3.4 s for bosses and for endless).
- **Toasts**: three visible at once, auto-dismissed by the lead, with tones frost/fire/gold/danger/spirit.
- **Tempo / Coach / Chronicle**: `SpeedControls` (1×/2×/3×) lives in the command deck; `CoachCard` is the four-step
  first-run prompt (dismissible; auto-completes at Wave 2); `NightChronicle` appears below the board on viewports
  ≥821 px tall, showing the four acts and twenty pips, with boss diamonds and the current/failed marker.

## Styling & QA

- CSS tokens come from `src/styles/base.css`; all HUD selectors are prefixed `ff-hud-`, `ff-side-`, `ff-shop-`,
  `ff-inspector-`, `ff-intel-`, `ff-dock-`, `ff-boss-`, `ff-banner-`, `ff-toast-`, plus lead prefixes
  `ff-speed`, `ff-coach`, `ff-chronicle`, `ff-confirm`.
- Layout checked at 1440×900, 1280×720 and 1024×768: no horizontal overflow; sidebar scrolls internally; deck holds
  AbilityDock + hint + Tempo without overlap; coach/toasts stay within the board; chronicle only appears on tall
  desktop viewports.
- Interactivity exercised through Playwright: shop selection by hotkey and click, placement, inspector upgrades and
  mastery cards, targeting cycle, sell, ability aim/cast, early wave call, pause, toasts, and boss bar rendering.
- `npm run typecheck` passes with the HUD in place; 6 Playwright E2E scenarios pass.

## Known limitations

- Compact 1024×768 layout uses a narrower 322 px sidebar and a smaller board; it is usable but the intended showcase is
  1440×900+.
- The HUD is presentation-only; all game authority remains in `src/game/engine.ts`.
