# Frostfall — Build Progress & Continuity Notes

> Working log and hand-off for the build. Every stage was committed and pushed to GitHub so work can resume from any
> point. Last updated: 2027-01-01 (Hal stability checkpoint recovery and independent review).

## Current status — stability branch under review (NOT release-ready)

GitHub recovered 2027-01-01. Reviewed implementation: `dev/stability-and-improvements` at
`97e06f55f44703612e52f20cb63c9ebc17641162`, eight commits ahead of `main` at
`2fa2d8bd6d3f66a133ae79ee59af98a4e76add6d`, zero behind. No newer work at the start of review.
The six-map release remains intact. This documentation checkpoint does not change game code or merge to main.
Use the **current** [AGENTS.md](AGENTS.md), [NEXT-STEPS.md](docs/NEXT-STEPS.md) and
[TEST-RESULTS.md](docs/TEST-RESULTS.md) instead of the historical counts and instructions below.

| Stability commit (oldest first) | Scope | Current assessment |
| --- | --- | --- |
| `9981b57` | Baseline evidence and project-scoped approval | Implemented; independent lockfile install succeeded |
| `64da85f` | Strict saved-state validation and recovery | Implemented; unit and full-map snapshot checks pass, recovery write-failure claim still open |
| `bdcf57c` | Dev/test-only debug bridge | Normal production JS scan and Firefox live board passed |
| `50415e8` | CI and browser matrix | Implemented tooling; latest remote E2E job failed, not release-certified |
| `192e799` | Shared 60 Hz timestep | Verified in app and bot; 18/18 results exactly reproduced |
| `fe6a136` | Lazy HUD and renderer | Built; entry JS 519.55 kB vs historical 852.04 kB; actual current load-time benchmark pending |
| `0a0496e` | Validated backup transfer | Normal-case tests added, but two confirmed P0 safety defects block release |
| `97e06f5` | Offline launcher and static production verification | Linux existing-dist and fresh-build HTTP smoke passed; Windows and full Chromium verifier not yet verified |

**Independent results:** npm ci, typecheck, 123/123 unit tests (6 files), build; all 18 reference bot cases at 60 Hz
match reported balance. 19,339 sampled live snapshots across those 18 campaigns validated. Normal built game booted
in Firefox at 1440×900, 1024×768 and 390×844, debug bridge absent, zero page/console errors and failed requests;
390×844 gameplay overflow is confirmed. Firefox E2E 7/9, WebKit E2E 8/9 (audit-only executable override); both failed the pause fixed-delay assertion, Firefox also failed keyboard Cancel in backup confirmation. Chromium launch blocked by environment. See TEST-RESULTS for evidence and limitations. GitHub Actions run
52835366056 passed install/typecheck/unit/build, failed E2E, and skipped production verification.

**P0 next task S09:** repair the live-run import overwrite on reload (actual production Firefox reproduction):
import of a Sundered Reach saved run from live Frostgate Settings is followed by stale Frostgate autosave and misleading
success. Next queued S10: fail-closed import/recovery when localStorage writes fail; S11: restore green CI. No balance,
architecture, art or content changes. Do not merge, force-push, or deploy. Record and verify every new checkpoint.

## Mission

Build **Frostfall: The Last Bastion** — an original, modern dark-fantasy tower defense inspired by the classic
Warcraft III: The Frozen Throne custom tower-defense maps. Playable in the browser, polished, tested, and saved in
`https://github.com/gregvaneyk/TowerDefense.git`.

## Historical six-map build status — COMPLETE (2026-12-29)

| Stage | Description | State |
| --- | --- | --- |
| 0 | GitHub access verified; repository cloned | ✅ done — commit `74c1344` |
| 1 | Foundation: Vite + React + TypeScript scaffold, design contracts, map/data content | ✅ done — commit `65977f1` |
| 2 | Simulation engine: towers, enemies, waves, abilities, economy, statuses, bosses | ✅ done — 42/42 tests |
| 3 | Canvas renderer: map art, towers, enemies, projectiles, weather, effects | ✅ done — integrated, stress-tested, 0 runtime errors |
| 4 | Interface: title, campaign select, HUD, tower shop/inspector, manual, settings, pause, results | ✅ done — integrated E2E |
| 5 | Audio: original procedural score + 35 SFX, volume/mute controls | ✅ done — 23/23 tests, real-Chrome audio QA |
| 6 | Integration: game loop, hotkeys, save/resume, progression, balance pass | ✅ done — see below |
| 7 | QA: unit tests, browser E2E, screenshots, layout/accessibility, balance | ✅ done — 72 unit + 7 E2E, 15 screenshots |
| 8 | Documentation, screenshots, final commit and push | ✅ done — see git log |

## Expansion — Three More Passes ✅ COMPLETE

The original 3-map build is complete (stages 0–8 below). On 2026-12-28 the user asked for **3 more maps, added one at a
time with progress saved after each**. Work is tracked in detail in `docs/EXPANSION_NOTES.md`.

| Map | Numeral | Biome | State |
| --- | --- | --- | --- |
| The Drowned Abbey | IV | Drowned — moonlit sea-green | ✅ complete — see git log `map 4` |
| Cinderforge | V | Ember — ash, basalt and lava | ✅ complete — see git log `map 5` |
| The Riven Sky | VI | Astral — indigo, starlight and aether | ✅ complete — see git log `map 6` |

Expansion rules: one map per commit + push; update `docs/EXPANSION_NOTES.md`, README, PROGRESS and DEVLOG each time;
add biome + palette + miniature + labels; run `typecheck`, unit tests, `balance --map=<id>`, E2E and a real browser
check; keep existing profiles compatible. Campaign now uses a two-page **pass archive** (I–III / IV–VI) so six cards
fit the existing layout; page switching selects the first pass on that page.

### Expansion final evidence (2026-12-29)

- **Commits:** `889d0bb` (map 4 — The Drowned Abbey + pass archive), `111600f` (map 5 — Cinderforge + centred partial
  pages), final map 6 commit (`map 6: add The Riven Sky and complete the six-pass campaign`) — all pushed to `main`.
- **Six maps, six biomes:** glacier (I), twilight (II), eclipse (III), drowned (IV), ember (V), astral (VI). Each has a
  unique 32×18 route/obstacle layout, new palette + miniature, start gold/lives and enemy HP/speed profile, and its own
  placement in the unlock chain.
- **Unlock chain:** Frostgate → Sundered → Hollow Crown → Drowned Abbey → Cinderforge → Riven Sky.
- **Balance (full `npm run balance`, final):** Wanderer **6/6 wins**; Warden **6/6 wins** (I 20/20, II 20/20, III 18/18,
  IV 14/20, V 3/26, VI 7/32); Nightmare **0/6 for the reference bot** — clears 19/20 on I–IV (final boss 0–7%) and
  14/20 on V–VI. Nightmare remains intentionally brutal. Full numbers in `docs/EXPANSION_NOTES.md` and QA report.
- **Tests:** `npm run typecheck` clean; `npm test` 72/72; `npm run test:e2e` **7/7** (new scenario: archive pages, sealed
  Deeper Dark, Cinderforge → Riven Sky unlock, both live runs); build + preview smoke; 15 screenshots (new: 11–14).
- **QA screenshots:** `docs/screenshots/11-campaign-deeper-dark.png`, `12-riven-sky.png`, `13-drowned-abbey.png`,
  `14-cinderforge.png`; earlier tour recaptured at 1440×900 with the six-pass archive.
- **Remaining optional work:** human sighted review of the new screenshots, optional Nightmare tuning, hosting/CI.

## What is in the repository

- **Game:** 6 maps × 20 waves × 3 difficulties (3 original + 3 expansion, two archive pages); 6 tower families × 3 tiers × 2 masteries; 10 enemy archetypes incl.
  4 bosses; 3 active abilities; Endless after victory; campaign unlocks; per-map/difficulty records; autosave/resume;
  settings/comfort; fully procedural WebAudio score and SFX.
- **Source:** `src/game/` pure simulation, `src/render/` Canvas world, `src/ui/` screens + HUD + sigils, `src/audio/`
  WebAudio engine, `src/state/` persistence, `src/App.tsx` integration.
- **Tests:** `src/game/engine.test.ts` (42), `src/state/storage.test.ts` (7), `src/audio/audio.test.ts` (23), and
  `tests/game.spec.ts` (7 Playwright end-to-end scenarios, incl. the six-pass archive/expansion flow).
- **Scripts:** `npm run dev|build|preview|typecheck|test|test:e2e|balance|screenshots`.
- **Docs:** `README.md`, `docs/ARCHITECTURE.md`, `ENGINE_NOTES.md`, `RENDERER_NOTES.md`, `HUD_NOTES.md`,
  `SCREENS_NOTES.md`, `AUDIO_NOTES.md`, `EXPANSION_NOTES.md`, `QA_REPORT.md`, `docs/screenshots/` (15 PNGs,\n  1440×900), `docs/DEVLOG.md`.
- **Supporting files:** `scripts/balance.ts` (headless auto-player), `scripts/capture.mjs`, `playwright.config.ts`,
  `public/favicon.svg`.

## Historical verification (original build; superseded by stability audit)

- `npm run typecheck` → 0 errors.
- `npm test` → **72/72** (engine 42, storage 7, audio 23).
- `npm run test:e2e` → **6/6** in ~1.0 min (Chromium, 1440×900; system Chrome).
- `npm run build` → success (JS ~844 kB / 244 kB gzip; CSS ~254 kB / 84 kB gzip; self-hosted fonts).
- Production preview smoke on `:4174` → title → campaign → game → towers → wave; 0 console/page errors, 0 bad requests.
- `npm run balance` → Wanderer 3/3 wins, Warden 3/3 wins, Nightmare clears 19/20 on every map, final boss at 0–7%.
- `npm run screenshots` → 11 screenshots written to `docs/screenshots/`.
- Zero page/console errors across scripts, E2E and manual browser runs after favicon fix.

## Access verification (if you resume work)

- Repository: `https://github.com/gregvaneyk/TowerDefense.git` (public, default branch `main`).
- Remote: `origin` points to the repository URL above. Earlier machine-specific identity and authentication details intentionally omitted in the current documentation; historical commits are preserved.
- GitHub CLI (`gh`) is not installed; use `git` and the GitHub REST API via PowerShell.
- Verify with: `git status --short --branch`, `git log --oneline -8`, `git ls-remote origin`.

## Historical resume / maintenance checklist (use AGENTS.md and docs/NEXT-STEPS.md now)

1. `cd TowerDefense`; `npm install` if `node_modules` is missing (Node 20+; developed on Node 26).
2. Run `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` to confirm the baseline.
3. Start `npm run dev` (http://127.0.0.1:4173) and play; `npm run screenshots` regenerates the docs gallery when the
   dev server is running.
4. For balance changes, edit `src/game/data.ts`, then run `npm run balance` and the unit tests; table lives in
   `docs/ENGINE_NOTES.md`, README and `docs/QA_REPORT.md`.
5. Commit and push any changes; keep `PROGRESS.md` / `docs/DEVLOG.md` updated.

## Historical DeepSeek environment facts

- Windows, PowerShell (`pwsh`), Node v26.15.0, npm 11.21.3, Git 2.56.1, system Chrome.
- Vite dev/preview default: `http://127.0.0.1:4173`; preview smoke used `:4174`.
- Playwright config uses system Chrome; set `CHROME_PATH` elsewhere.

## Working rules used

- All progress went into the GitHub repo; stages 0, 1 and a WIP checkpoint were committed and pushed before the final
  commit. Remaining final files are in the last commit.
- Gameplay logic stays pure/testable in `src/game/`; rendering in `src/render/`; UI in `src/ui/`.
- Original IP only: no Warcraft names, art, audio, or trademarks. “Inspired by classic Warcraft III custom TD maps” is
  stated as inspiration and non-affiliation only.
- Definition of done: 3 maps × 20 waves × 3 difficulties, 6 tower families with 2 masteries, 10 enemy types incl.
  4 bosses, 3 abilities, saves/progress, generated audio, tested in a real browser. All met.

## Stage notes

### Stage 0 — GitHub access & scaffold
- Cloned empty repo (initial README); confirmed HTTPS push access; installed React 19, Vite, TS, lucide-react,
  self-hosted Cinzel/Manrope fonts, Vitest, tsx, Playwright; Vite/TS scaffold and `.gitignore`.
- Pushed `74c1344` ("stage 0: scaffold project and record build progress").

### Stage 1 — Foundation
- Wrote `types.ts`, `maps.ts` (3 maps, 32×18, rounded path sampling, ASCII validation, lengths 2994/3058/3346 px),
  `data.ts` (full roster/waves/abilities/difficulties), `ARCHITECTURE.md`, `base.css`, `storage.ts`, `storage.test.ts`.
- Pushed `65977f1` ("stage 1: game contracts, maps, content data, design tokens and storage").

### Stages 2–5 — Parallel team build
- Shared team tasks: task-1 engine, task-2 renderer, task-3 screens, task-4 HUD, task-5 audio.
- Engine: `engine2` wrote `src/game/engine.ts`; `engine3` added 42 tests; lead fixed test assumptions and added
  `scripts/balance.ts`.
- Renderer: full Canvas art/effect modules + `GameCanvas`/`renderer.ts`; lead fixed one TS narrowing issue and
  exercised all masteries + Wave 20 + all maps.
- Screens: `menu-art.tsx`, `menu-manual.tsx`, `screens.tsx`, `screens.css` (title/campaign/manual/settings/pause/
  results + sound); lead fixed locked-map selection and removed a duplicate reset-confirm path.
- HUD: `hud.tsx`/`sigils.tsx`/`hud.css`; lead added `extras.tsx` (Tempo, coach), `chronicle.tsx` (Long Night rail),
  layout in `game.css`, and wired all props in `App.tsx`.
- Audio: complete WebAudio engine, 6 scores, 35 SFX, tests and `AUDIO_NOTES.md`.
- A WIP checkpoint was pushed as `1be06c5` ("wip: engine, renderer art, HUD, audio and screens landing").

### Stage 6 — Integration & tuning
- `App.tsx`: fixed-step 60 Hz loop, speed 1×/2×/3×, hotkeys (1–6, Q/W/E, Space/N, P, Esc, M, U, F), placement,
  inspector actions, targeting, abilities, pause, settings, save/resume, autosave, campaign records/unlocks, endless,
  results, first-run coach, diagnostics bridge `window.__FROSTFALL__` for QA.
- Bugs fixed: favicon 404; sealed-pass click deselecting valid pass; double reset confirmation; defeat grade S;
  campaign default locked map; board/sidebar alignment via tall-viewport chronicle; audio engine TS; ranger tier
  comparison; Vite config typing.
- Balance tuned (boss HP/leaks, Nightmare multipliers) so Warden bot wins all maps and Nightmare reaches final boss;
  details in `docs/ENGINE_NOTES.md` and README.

### Stage 7 — QA
- 72 unit tests, 6 Playwright E2E scenarios, layout probes at 1440×900/1280×720/1024×768, stress combat run, all-map
  runs, production preview smoke, audio measurements, screenshot tour.
- See `docs/QA_REPORT.md` for full evidence, fixes and known limitations.

### Stage 8 — Documentation & delivery
- Final README with screenshot gallery and notes; QA report; engine/renderer/HUD notes; dev log; screenshot files;
  cleanup of fallback/temp/preview/scratch files; final commit and push.

## Continuity warnings / gotchas

- **Subagent TRANSPORT failures:** `engine`, `engine2`, `hud`, `renderer`, `engine3`, `hud2` each delivered files and
  then failed with a transport error before finishing. Always inspect the filesystem after a failure; `engine3`'s
  test suite was finished/fixed by the lead, `hud2` CSS landed, `engine3` docs were authored by lead. No unfinished
  agent is needed for the final build.
- **Synced workspace / file locks:** editing some existing files with `apply_patch` intermittently failed with Win32 EIO
  sharing violations; writes sometimes succeeded on retry or via PowerShell `[IO.File]::WriteAllText`. This affected
  editing only, never runtime.
- **Screenshots/visual review:** the model had no image input; visual checks used DOM geometry, computed styles,
  pixel/luminance stats and ASCII previews. Screenshots are committed for a human glance.
- **Nightmare:** auto-player loses at Wave 20 with final boss at 0–7%. Intended hard; tune `DIFFICULTIES.nightmare`
  if playtesting says it is unfair.
- **No live deployment URL:** repo is complete and buildable; hosting (e.g. GitHub Pages) still needs enabling on the
  repo/host. `vite.config.ts` uses `base: './'` so `dist/` is portable.
- **Temp artifacts removed:** `_qa/`, `_preview/`, `_hud-preview/`, `test-results/`, `screens-lead.*`,
  `lead-widgets.tsx`, scratch scripts were deleted before the final commit. `dist/`, `node_modules/`, and root
  `screenshots/` are git-ignored; `docs/screenshots/` is committed.

## Historical optional next steps (superseded by stability queue)

1. Have a sighted human review `docs/screenshots/` and play one full Warden run for feel; tune ability numbers or
   Nightmare if needed.
2. Add a GitHub Actions workflow (typecheck/unit/E2E) and optionally enable Pages to publish `dist/`.
3. Consider route-level code splitting for the large single JS chunk.
4. Add Firefox/WebKit runs to Playwright and a small mobile-portrait layout.
