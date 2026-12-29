# Frostfall — Architecture & Team Contracts

## Product in one paragraph

**Frostfall: The Last Bastion** is an original dark-fantasy tower defense for the browser, inspired by the classic
Warcraft III custom tower-defense maps. The player defends the northern watch across 6 handcrafted maps (3 original + 3 expansion), each with
20 waves and a final boss, 3 difficulties, 6 tower families with level 3 → mastery specialisations, 10 enemy types,
3 active hero abilities, and an Endless mode. Runs entirely client-side (Vite + React + TypeScript + Canvas 2D +
WebAudio), with no backend and no copyrighted Warcraft assets.

## Stack & commands

- Vite 8, React 19, TypeScript (strict), Canvas 2D, WebAudio.
- `npm run dev` → http://127.0.0.1:4173
- `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`
- Tests: engine in `src/game/engine.test.ts`, browser E2E under `tests/` using Playwright Core + system Chrome.

## Folder ownership

| Path | Owner | Contents |
| --- | --- | --- |
| `src/game/types.ts`, `maps.ts`, `data.ts` | lead (frozen contract) | types, maps, content, helpers. Ask lead before changing. |
| `src/game/engine.ts`, `engine.test.ts`, `scripts/balance.ts` | engine agent | simulation, commands, events, tests |
| `src/render/**`, `src/styles/render.css` | renderer agent | canvas game renderer, particles, map art |
| `src/ui/screens.tsx`, `screens.css`, `src/ui/menu-*` | screens agent | title, campaign select, manual/settings/pause/results modals |
| `src/ui/hud.tsx`, `hud.css`, `src/ui/sigils.tsx` | hud agent | in-game HUD: top bar, sidebar, shop, inspector, wave intel, abilities, toasts, banners |
| `src/audio/**` | audio agent | procedural music + SFX engine |
| `src/App.tsx`, `src/styles/base.css`, `src/styles/game.css`, `src/state/**`, `src/main.tsx` | lead | design tokens, app shell, game loop, persistence, integration |
| `tests/**` (e2e), `docs/**`, `README.md`, `PROGRESS.md` | lead / QA | docs, tests, screenshots, progress |

Do not edit another owner's files. If a contract change is needed, message the lead.

## Game contracts (already implemented)

Read these files before writing code:

- `src/game/types.ts` — every shared type (`GameState`, `GameEvent`, `Tower`, `Enemy`, `MapDef`, etc.).
- `src/game/maps.ts` — 32×18 grid, `cell = 48`, world `1536×864`; `MAPS`, `MAP_ORDER`, `samplePath`,
  `positionOnPath`, `pointToCell`, `cellCenter`, `getPathPolyline`, `getPathPreview`, `isBuildableCell`.
- `src/game/data.ts` — `TOWERS`, `ENEMIES`, `WAVES`, `ABILITIES`, `DIFFICULTIES`, `MAPS` re-export,
  `getWaveDef(wave)`, `getWaveHpMult`, `getWaveClearBonus`, `getTowerLevelDef(def, level, mastery)`.

### Engine API (engine agent must export from `src/game/engine.ts`)

```ts
createGame(config: GameConfig): GameState
stepGame(state: GameState, dtSeconds: number): void
continueEndless(state: GameState): CommandResult

canPlaceTower(state, type, cellX, cellY): PlacementCheck
placeTower(state, type, cellX, cellY): CommandResult
upgradeTower(state, towerId, mastery?: MasteryId): CommandResult
sellTower(state, towerId): CommandResult
setTargeting(state, towerId, mode): CommandResult
startNextWave(state): CommandResult          // only during prep; grants early-call gold
castAbility(state, abilityId, x?: number, y?: number): CommandResult

getTowerStats(state, tower): EffectiveTowerStats
getTowerAt(state, x, y): Tower | null        // world-space hit test (~28px radius)
getTowerAtCell(state, cellX, cellY): Tower | null
drainEvents(state): GameEvent[]              // returns queued events and clears state.events
getSellValue(tower): number                  // floor(totalSpent * 0.7)
getRequiredXp?(...): never                   // not needed
```

Implementation rules:

- Pure, deterministic, serialisable state; no `Date.now()` / `Math.random()` inside logic. `startedAt` may be
  `0` from createGame and set by the app; engine timing uses `state.time`.
- `stepGame` is a no-op during `victory` / `defeat`; clamp `dt` to a safe maximum (e.g. 0.25 s) and sub-step or
  tolerate large dt safely. App drives at 60fps and may pass up to 0.1 s.
- Events are pushed into `state.events`; `drainEvents` returns and clears. Cap DoT damage-number events to avoid spam
  (DoTs may emit `dot` events but not more than ~4/s per enemy). Every enemy death/leak must emit exactly once.
- `wave`: starts at 1; during prep it is the upcoming wave; during combat the current wave; after victory it stays 20;
  after defeat it is the wave that killed you. After `continueEndless` it becomes 21 and `endless = true`.
- First prep: `START_PREP_TIME` (30s). After non-final wave clear: `BETWEEN_PREP_TIME` (12s) then next wave. Early call
  bonus = `Math.ceil(state.prepTimer)` gold. `getWaveClearBonus(wave)` is awarded at wave clear.
- Wave 20 clear → `phase = 'victory'`, emit `victory`, +2000 score + lives*100. `continueEndless` from victory only.
- Lives: leaking subtracts `def.leak`; `phase='defeat'` immediately when lives reach 0. Never below 0.
- Enemy HP = `def.hp * getWaveHpMult(wave) * map.hpMult * difficulty.enemyHpMult`. Speed =
  `def.speed * map.speedMult * difficulty.enemySpeedMult`. Starting gold = `round(map.gold * diff.goldMult)`;
  starting lives = `max(1, round(map.lives * diff.livesMult))`.
- Movement: `positionOnPath(map, distance, laneOffset)`; lane offsets deterministic (±6–10px; bosses 0). Spawn at
  distance 0. At/after `map.pathLength` the enemy leaks.
- Damage:
  `raw * (school==='physical' ? 1-clamp01(armor) : school==='magic' ? 1-clamp01(ward - activeWardShred) : 1)`
  then `* (1 + activeCursePct)`; round only for events, keep float HP. Direct tower hits may crit (ranger) and
  apply `bonusVsSlowedPct` / `bonusVsBossPct` before mitigation. DoTs ignore armor/ward but respect curse.
  `executePct` applies after a direct tower hit to non-boss enemies, emitting an `execute` damage event / death;
  never executes bosses. `wardShredPct` sets `wardShredPct = max(current, new)` and `wardShredUntil = max(until, now+dur)`.
  `stats.damageDealt` counts actual HP removed (not overkill). Tower `damageDone` counts direct damage from that tower.
- Statuses: strongest slow wins and duration is refreshed; effective slow = `min(0.8, slow * (1 - slowResist))`;
  Timeglass aura slow does not stack with the strongest direct slow (take max); `ccResist` scales stun/freeze duration;
  stun stops movement only; burn/poison are refreshed on reapplication (max dps, max duration); curse likewise.
- Tower fire: support (`ward`) towers never fire. Attack when `cooldown <= 0` and a target exists in effective range
  (`<=`, using center distances). Target priority: `first` = greatest `distance`; `last` = least distance;
  `strong` = greatest current `hp`; `near` = closest to tower. On fire: set cooldown to `1/fireRate`, increment
  `attackCounter` and `shots`, emit `towerShot`, apply effects. Extra targets for Windrunner: up to
  `bonusTargets` other enemies in range, each takes `bonusTargetPct` of damage and can crit. Chain lightning picks
  nearest not-yet-hit enemy within `chainRange` of the previous target, `chainFalloff` per jump, for
  `chainCount` extra targets. Mortar: impact point = primary target's position at fire time; full damage within
  `splashRadius` of that point; apply burn to all hit. Frost: primary damage + slow; all enemies within
  `chillRadius` of the primary target get the slow (no splash damage); stun if `attackCounter % stunEvery === 0`
  on the primary. Hex: direct damage + poison + curse on primary; plague on death spreads current poison to up to 4
  living enemies within `plagueRadius` (not bosses). Ward: no attacks; enemy aura slow computed every step.
- Auras: for each non-ward tower find the strongest covering ward aura (highest `damagePct`; ties by radius) from
  levelled ward towers within `aura.radius`; apply that single aura's damage/range/rate multipliers. Auras never
  stack and never affect ward towers themselves. Rally multiplies fire rate by `1 + hastePct` (40%) for 9s.
  `getTowerStats` returns buffed damage/fireRate/range plus `buffDamagePct`, `buffRangePct`, `buffRatePct`,
  `rallyActive`, and for ward towers `range = aura.radius`.
- Abilities: cooldowns tick down every step while phase is prep/combat. `nova`: immediate magic damage at (x,y)
  within radius and 50% slow 3.5s. `starfall`: schedule a `PendingStrike` (damage = 220+26*wave, true) for
  `state.time + 0.65`; on resolution damage all enemies in radius, emit `abilityImpact`. `rally`: set
  `rallyUntil = max(rallyUntil, time + 9)`. Casting validates cooldown and (for targeted) point inside map; charge
  cooldown immediately. Abilities may be cast in prep or combat. Starfall ticks interact with pendingStrikes in step.
- Bosses: `summonAt` triggers once per threshold (descending order), spawning adds at the boss's current distance
  minus 30–40px per add (clamped ≥0; lane offset 0) with normal wave scaling; emit `bossSummon`. Trigger after any
  damage. `enrageAt` triggers once when hp/maxHp falls to/below threshold; sets enraged, emit `bossEnrage`; speed is
  multiplied by `1 + enrageSpeedPct`. `regenPctPerSec` heals maxHp * pct per second. `healAura`: each enemy with
  `healAura` heals nearby living **non-boss** allies (not itself, not bosses) within radius for the strongest
  `healPctPerSec` of the recipient's max HP per second, capped at maxHp. Do not emit damage events for healing.
- Economy: bounties on kill; `stats.goldEarned` includes bounties, wave bonuses, early-call bonuses, sell refunds? —
  count bounties + bonuses only; keep `goldSpent` for placements/upgrades. `stats.score`: kills `bounty*5 + wave*3`
  (bosses add `500`), wave clear `wave*100`, victory bonus `2000 + lives*100`; apply difficulty `scoreMult` only
  when reporting/grade? Simpler: multiply all score additions by `difficulty.scoreMult` at the end of each addition
  and round. UI displays `Math.round(stats.score)`.
- Serialisation: state must survive `JSON.parse(JSON.stringify(state))`; all numeric/primitive/array/object. No Maps/Sets/functions.

### Renderer contract (renderer agent)

Export from `src/render/GameCanvas.tsx` (and re-export via `src/render/index.ts`):

- `GameCanvas` React component with a `forwardRef` handle `{ pushEvents(events: GameEvent[]): void; getCanvas?(): HTMLCanvasElement | null }`.
- Required props (lead will pass): `state: GameState` (live, mutated in place by the loop), `map: MapDef`,
  `selectedTowerId: number | null`, `placementType: TowerType | null`, `activeAbility: AbilityId | null`,
  `showDamageNumbers: boolean`, `reducedMotion: boolean`, `onWorldClick(world: Vec2, cell: { cx: number; cy: number }): void`,
  `onCancel(): void`.
- Read `state` live each animation frame; never cache immutable snapshots. Use `requestAnimationFrame`, pause effects
  when `document.hidden`. Canvas aspect ratio 16:9, fills its container. Convert pointer coords to the 1536×864 world.
- Draw the entire game world (map, path, decor, towers, enemies, projectiles/effects, range ring for selected tower,
  valid/invalid ghost & range preview while placing, ability target radius while aiming, hover highlight).
  Snow/ash motes, health bars, boss bar support, status tint. Render damage numbers from `pushEvents`
  (`enemyDamaged` with kind hit/ability, crit highlighted). Do not draw DOM overlays that duplicate HUD.
- Pointer: left click → `onWorldClick(world, cell)`; right click / context menu → `onCancel()`; pointermove updates
  hover. Do not attach global keyboard handlers (App handles hotkeys).
- Keep 60fps with <200 enemies: pre-render static map to offscreen canvas (cached per map + DPR), limit particles,
  avoid per-frame gradient allocation where practical. Respect `reducedMotion` (less shake/particles, no camera shake).
- Art direction: painterly top-down dark-fantasy diorama; rich environment (snow banks, pine forests, frozen lakes,
  ruined stone, embers/torches, aurora light), clear readable road, distinct tower silhouettes (6 families, upgraded
  tiers visibly richer, mastery variants differentiated), charismatic enemy silhouettes (undead footmen, ghouls,
  robed healers, bone golems, ghosts, mounted knights, 4 crowns/bosses). No external images or copyrighted assets.

### Screens UI contract (screens agent)

Files: `src/ui/screens.tsx`, `src/ui/screens.css` (plus optional `src/ui/menu-*`). Do not modify App/basics.

Export React components; lead will integrate:

- `TitleScreen` — logo/title "FROSTFALL", subtitle "THE LAST BASTION", animated/rich atmospheric backdrop
  (original SVG/CSS: aurora, mountains, citadel silhouette, snow, embers), primary buttons (Continue if save
  exists, New Vigil, How to Play, Settings), small footer "Inspired by the classic Warcraft III custom tower-defense
  maps" + "An original game • No affiliation with Blizzard Entertainment", save summary/best score if available.
- `CampaignScreen` — paginated pass archive (3 map cards per page: I–III / IV–VI; path-preview SVG via `getPathPreview`, name, numeral, description, difficulty
  label, lock state, best record/cleared badge), difficulty selector (3), selected map/difficulty details, Begin
  Vigil, Back, Manual/Settings access, with `onStart(mapId, difficulty)`, progress data.
- `ManualModal` — visually excellent field manual: overview, controls & hotkeys, tower roles, enemy/affix summary,
  economy/tips, abilities, accessibility note. Tabs or sections, scrollable, close.
- `SettingsModal` — music & SFX volume sliders (0–100), mute, reduced motion, show damage numbers, screen shake;
  buttons reset progress? (lead handles reset confirmation separately or include optional callback). Close.
- `PauseModal` — Resume, How to Play, Settings, Restart Vigil, Abandon to Campaign, with mini progress summary.
- `ResultsModal` — victory / defeat / endless-run ended. Stats, grade (S/A/B/C computed by lead and passed in),
  score, new-best badge, buttons: Continue into Endless (victory only), Retry, Change Map / Campaign. Atmospheric.
- `ConfirmDialog` / reset progress confirmation if needed (optional).

The lead will pass props; make them explicit, documented TS interfaces exported from `screens.tsx`. Use actual
data exports from `src/game/data.ts` and types. Use `lucide-react` icons; custom SVG for logo/ornaments/backdrop.
CSS class prefixes: `ff-title-`, `ff-campaign-`, `ff-modal-`, `ff-results-`, `ff-settings-`, `ff-manual-`.
Must look excellent at 1440×900 and 1280×720, usable at 1024×768; scroll on small viewports. Keyboard focus visible,
Escape closes modals, aria labels. Avoid generic AI look: no purple-to-cyan gradient buttons everywhere, no emoji.

### HUD contract (hud agent)

Files: `src/ui/hud.tsx`, `src/ui/hud.css`, `src/ui/sigils.tsx`. Export components + prop interfaces and a compact
`docs/HUD_NOTES.md` (how to integrate). Lead integrates into the layout. Wanted components:

- `TopBar`: brand mark/wordmark, map numeral+name, current wave/act, lives, gold, pause button, settings/menu button,
  sound toggle; compact, premium. Props include state, map, paused, callbacks (pause, settings, quit/exit, toggle
  sound?) — lead adapts.
- `TowerShop`: six tower "blueprints" in a 2-col or 3-col grid (inside ~360px sidebar): tower sigil/icon (custom SVG
  or styled glyph, not plain emoji), name, role, cost, affordability state, selected/placing state. Hotkeys 1–6
  shown. Clicking selects placement. Hover/focus shows tooltip/description. For 6 families with color identity.
  Provide an `onSelect(type)` prop, `selected` placementType, `gold`, `disabled` (non-active phase).
- `TowerInspector`: when a tower is selected: name/level/mastery, role, flavor/description, current effective stats
  (getTowerStats), buff indicators, kill/damage stats, targeting mode controls (First / Last / Strongest / Nearest),
  upgrade preview and upgrade button, mastery choice cards for level 3 (two choices at level 4), sell button with
  refund, close/back. Uses data + engine helper or stats passed via props (lead can pass `stats`, `upgradeOptions`,
  callbacks). Keep in sidebar width, scroll internally if needed.
- `WaveIntel`: next/current wave card: wave name/subtitle, enemy composition chips with counts and warning icons
  (boss/armored/warded/healer), tip, prep countdown + "Call Wave" button with early-call bonus, or "Wave in
  progress" / boss status. Should make the next threat obvious.
- `AbilityDock`: 3 abilities with icon, keycap (Q/W/E), cooldown sweep/remaining, ready/active/targeting states,
  tooltip with damage numbers for current wave. Click handlers. Compact overlay at the bottom of the board.
- `BossBar`: boss name/epithet, large health bar with segment thresholds, enrage/summon hints; hidden when no boss.
- `WaveBanner`: brief announcement when a wave starts ("Wave V — The Gravewarden", boss variant) — lead controls
  visibility/animation or component accepts `wave`, `playKey`; can simply render when `announcement` non-null.
- `ToastStack` / `GameNotices`: error/notice toasts (e.g. "Not enough gold", "Cannot build there", "Runeward aura
  does not stack") and possibly tutorial hints. Lead controls toast list; design component API.
- `TutorialHint`: optional first-run contextual coach card (e.g., "Choose a tower → place near the path → call the
  wave"), dismissible; lead can show for first N steps. Could be part of HUD or lead. If included, document.
- `GameSidebar` wrappers/individual pieces: lead will compose; export pieces listed above. Use `getTowerStats`,
  `TOWERS`, `ENEMIES`, `getWaveDef`, `getTowerLevelDef`, etc. from game layer. CSS prefix `ff-hud-`/`ff-side-`.

### Audio contract (audio agent)

Files: `src/audio/**`. Export singleton `audio: AudioEngine` from `src/audio/index.ts` with:
`unlock(): Promise<void> | void`, `playMusic(mode: 'menu'|'campaign'|'battle'|'boss'|'victory'|'defeat'): void`,
`stopMusic(): void`, `setMusicVolume(0..1): void`, `setSfxVolume(0..1): void`, `setMuted(boolean): void`,
`handleGameEvents(events: GameEvent[]): void`, `playSfx(name: SfxName): void`, `dispose(): void`.
Original procedural ambient score (cold northern fantasy; layered drones, choir-like pads, lyre/bell motifs, low
drums on battle/boss) and SFX mapped from GameEvent + UI clicks. Must work after first user gesture; never throw if
AudioContext unavailable (graceful no-op). Keep master output modest. Document in `docs/AUDIO_NOTES.md`, including
SfxName list and how to integrate. No external audio assets or copyrighted melodies.

## Design system

See `src/styles/base.css` for CSS tokens. Short version:

- Mood: "moonlit frost citadel at the edge of the world" — deep ink navy, blue-black stone, silver frost, warm
  embers/gold for hope, restrained crimson for danger. Painterly, cinematic, premium; not neon cyber, not cartoon.
- Fonts: `'Cinzel'` for display/headings (use tracking + gold/ice accents), `'Manrope'` for UI/body/numbers.
- Core tokens: `--ink-950 #050811`, `--ink-900 #080d18`, `--ink-800 #0f192b`, `--ink-700 #182a43`,
  `--text-1 #f2f7ff`, `--text-2 #b6c7db`, `--text-3 #7e93ad`, `--frost-300 #a5e8ff`, `--frost-400 #72d5fb`,
  `--gold-300 #ffe3ad`, `--gold-400 #f4c978`, `--ember-400 #ff9a62`, `--jade-400 #6fe3b1`,
  `--danger-400 #ff7a7a`, `--violet-400 #c7a4ff`.
- Motifs: thin engraved double borders, corner runes/ice-crystal flourishes, frosted glass panels, subtle noise,
  compass/snowflake sigil for the brand, restrained glow. Avoid excessive rounded "SaaS cards", emoji, stock-UI look.
- Motion: purposeful (reveal, shimmer, snow, embers, button glow); respect `prefers-reduced-motion` and app setting.
- Accessibility: visible focus, aria labels on icon buttons, minimum 4.5 contrast for body text, don't encode
  information by color alone (use labels/icons), keyboard support.
