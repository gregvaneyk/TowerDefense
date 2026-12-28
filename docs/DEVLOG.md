# Development Log

Short, factual notes on each stage. Newest entries at the bottom.

## 2026-12-25 — Stage 0: Repository access

- Verified repo is public, branch `main`, initial commit `945691d`.
- Cloned to the local workspace. `git push --dry-run` reported `Everything up-to-date`, confirming credentials.
- Installed dependencies (React, Vite, TypeScript, Vitest, Playwright, fonts, icons). Pushed `74c1344`.

## 2026-12-25 — Stage 1: Foundation

- Added shared types, 3 maps, full content data, architecture contracts, base design tokens, and storage helpers.
- Verified all map grids and path lengths via tsx. Pushed `65977f1`.
- Kicked off five parallel workstreams (engine, renderer, screens, HUD, audio) on shared tasks.
- First engine subagent failed with a transport error before producing files; spawned `engine2` and reassigned task-1.

## 2026-12-25 — Stages 2–5: Team build + checkpoints

- `engine2` wrote `src/game/engine.ts`; it too died after writing. `engine3` added a 42-test suite; lead fixed the
  test assumptions and added the balance auto-player.
- Renderer produced full art modules and the Canvas surface; HUD produced TSX/sigils and CSS; screens produced
  `menu-art`, `menu-manual`, `screens.tsx`/CSS; audio delivered engine + 6 scores + 35 SFX + 23 tests.
- A WIP checkpoint was pushed as `1be06c5` after files landed.

## 2026-12-25 — Stage 6: Integration & tuning

- Wrote `App.tsx`: fixed-step loop, speed controls, hotkeys, placement, inspector actions, targeting, abilities,
  pause/settings/manual, autosave/resume, campaign progress/unlocks, endless, results, first-run coach, QA bridge.
- Added Long Night chronicle rail and top-aligned tall-desktop layout; `coachCard`, Tempo controls, reset handling.
- Fixed: initial locked-map selection; locked pass deselecting valid pass; double reset confirmation; defeat grade;
  favicon 404; ranger TS narrowing; Vite config typing; audio TS issue (audio owner fixed before handoff).
- Tuned boss HP/leak values and Nightmare multipliers after balance bot failed every Warden run; balance then gave
  Warden 3/3 wins and Nightmare wave-20 losses (final boss 0–7%). Updated tests/README accordingly.

## 2026-12-25 — Stage 7: QA

- 72/72 unit tests, 6/6 Playwright E2E scenarios, build + production preview smoke with zero errors, layout probes
  at 1440×900/1280×720/1024×768, all-mastery + Wave 20 stress run, all-map runs, screenshot tour (11 PNGs).
- Authored QA report and engine/renderer/HUD notes.

## 2026-12-25 — Stage 8: Documentation & delivery

- Final README (gallery, controls, guides, architecture, credits), PROGRESS handoff, DEVLOG, QA report, notes.
- Removed fallback/temp/preview/scratch artifacts; committed screenshots; final commit and push to `main`.
- Known follow-ups: human sighted review of screenshots, optional Nightmare tuning, optional CI/Pages workflow.
## 2026-12-28 — Expansion: Map IV — The Drowned Abbey

- User requested 3 more maps, added one at a time with progress saved after each.
- Added `drownedabbey` (MapId + new `drowned` Biome), 65-cell flooded cloister route with eleven bridge groups,
  new `drowned` render palette + mini palette, labels, start values and tests.
- Campaign converted to a paginated pass archive (3 cards per page, "The First Watch" / "The Deeper Dark") so 4–6
  passes fit the existing layout; title/campaign pass counts now dynamic; pips show all passes.
- Manual copy made count-neutral. `scripts/balance.ts` gained `--map=<id>`.
- Balance: Wanderer WIN 25/25; Warden WIN 14/20; Nightmare LOSS at Wave 20 (19 cleared, boss at 5%).
- Verified: typecheck clean, 72/72 unit, 6/6 E2E, campaign archive at 1440×900/1280×720/1024×768, fresh-profile
  sealed Pass IV, cleared-I–III profile auto-lands on page 2, live Drowned Abbey run begun, zero console/page errors.
- Committed and pushed (see git log `map 4`). Next: Map V — Cinderforge.
## 2026-12-28 — Expansion: Map V — Cinderforge

- Added `cinderforge` (MapId + new `ember` Biome), 75-cell lava-foundry zigzag (~3,600 px) with five bridge groups,
  new ember render palette + mini palette, labels "Cinder"/"Cinder forge", start values and tests.
- Campaign page 2 now holds two centred cards; added data-page-count layout rules for 1-/2-card pages and responsive
  fallback. `scripts/balance.ts` `--map` filter kept; 14-tower bot retained after 18-tower experiment hurt boss kills.
- Balance tuning: several Warden-loss configurations ended at `hpMult 1.25 / speedMult 1.04 / gold 400 / lives 26 /
  Merciless`, giving Wanderer WIN 33/33, Warden WIN 3/26, Nightmare LOSS at Wave 15 (14 cleared, boss at 7%).
- Verified: typecheck clean, 72/72 unit, 6/6 E2E, page-2 layouts at 1440×900/1280×720/1024×768, cleared-I–IV profile
  auto-lands on Cinderforge, live run gold 400/lives 26, ember battlefield rendered, zero console/page errors.
- Committed and pushed (see git log `map 5`). Next: Map VI — The Riven Sky.