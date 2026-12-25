# Renderer Notes

The world is drawn on a single Canvas 2D surface at a logical **1536×864** resolution (32×18 cells of 48 px), scaled to
its container at device-pixel-ratio crispness. React owns only the frame and HUD; the canvas reads the live mutable
`GameState` every animation frame and never caches gameplay state.

## Integration

`src/render/GameCanvas.tsx` exports `GameCanvas` (named + default) and the `GameCanvasHandle` type.

```tsx
const canvasRef = useRef<GameCanvasHandle>(null);
<GameCanvas
  ref={canvasRef}
  state={state}                    // live GameState, mutated by the simulation loop
  map={map}                        // MapDef from src/game/maps.ts
  selectedTowerId={selectedTowerId}
  placementType={placementType}
  activeAbility={activeAbility}
  showDamageNumbers={settings.damageNumbers}
  reducedMotion={settings.reducedMotion || !settings.screenShake}
  onWorldClick={(world, cell) => { /* place / cast / select */ }}
  onCancel={handleCancelMode}      // right-click / context menu
/>
```

After each simulation step the app drains `GameEvent`s and calls `canvasRef.current?.pushEvents(events)`. The renderer
also receives the same events for audio; it queues visual effects for shots, mortars, frost, lightning, hex, starfall,
nova, rally, deaths, leaks, boss summons/enrage, etc.

`src/render/index.ts` re-exports `GameCanvas` and its types. `src/styles/render.css` provides the minimal canvas frame
rules (`ff-canvas*`); layout and overlays live in the app shell (`src/styles/game.css`).

## Modules

- `renderer.ts` — master draw loop, camera/coordinate mapping, canvas sizing, pointer state, range/placement/ability
  overlays, event ingestion and effect scheduling.
- `terrain.ts`, `decor.ts`, `mapArt.ts`, `weather.ts`, `palette.ts`, `mapTypes.ts`, `rng.ts`, `geom.ts`, `sprites.ts`
  — pre-rendered static map layer (terrain, path, forests, rocks, frozen water/bridges, ruins, torch glow, snowmelt,
  aurora light, vignette), deterministic particles, drawing utilities.
- `towers/{ranger,mortar,frost,storm,hex,ward}.ts`, `towers/prims.ts`, `towerArt.ts` — six bespoke tower designs with
  tier 1–3 structure upgrades and visibly distinct mastery variants, rotating heads/recoil, attack flashes.
- `enemyArt.ts` — ten original silhouettes with walk bob, facing, hit flash, status indicators, health bars and unique
  boss crowns/auras.
- `fx.ts`, `overlays.ts` — projectiles, area effects, damage numbers, range rings, valid/invalid ghost previews, boss
  bars, starfall telegraph, etc.

## Behaviour & performance

- Static map art is rendered once per map/DPR into an offscreen canvas and blitted per frame; weather particles are
  cheap deterministic motes. Effect counts and particles are bounded; `reducedMotion` / disabled screen shake calm
  camera shake and heavy particles.
- Pointer events are converted from client coordinates into 1536×864 world space; `cell` is derived with the 48 px
  grid. Left click calls `onWorldClick(world, cell)`; right-click/context menu calls `onCancel()`.
- Hover previews: invalid/valid tower ghost with range ring, selected tower range ring, ability aim radius, and a subtle
  hover cell highlight. All UI chrome (top bar, sidebar, dock, banners) is React.
- The loop stops after victory/defeat naturally because the simulation freezes; effects still settle. Hidden tabs are
  handled by the browser's rAF throttling and the simulation loop's `document.hidden` guard.

## QA evidence

- Full first-wave browser run (4 rangers, 8 thralls) and a stress run building one of every tower to its mastery and
  jumping to Wave 20 produced **zero page/console errors** with all event types exercised (shots, chains, splash,
  DoTs, starfall, nova, rally, boss summons/enrage).
- Screenshots in `docs/screenshots/` show the integrated canvas at 1440×900: see `03-game-prep.png`,
  `04-mastery-choice.png`, `05-boss-battle.png`, and `10-campaign-unlocked.png` etc.
- Static visual review was done through DOM geometry, pixel statistics and luminance previews (the build model has no
  image input); the PNGs are committed for a sighted human review.

## Known limits

- Chromium (system Chrome) is the tested engine; no Safari/Firefox-specific canvas testing was performed.
- Rendering is 2D canvas, CPU-composited; 100+ enemies are supported by the loop/effects budget, but heavy continuous
  particle spam is intentionally avoided.
- The art is entirely procedural/vector: there are no raster sprite sheets or external assets; all tokens, names and
  art are original.
