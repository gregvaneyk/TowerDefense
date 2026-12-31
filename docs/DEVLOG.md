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
## 2026-12-29 — Expansion: Map VI — The Riven Sky + six-map final QA

- Added `rivensky` (MapId + new `astral` Biome), 81-cell / ~3,888 px observatory route with four bridge groups, new
  astral render palette + mini palette, labels "Astral"/"Riven sky", start values 430 gold / 32 lives, tests.
- Balance tuning: initial `1.33/1.06/430/24` gave Wanderer 12/30 and Warden LOSS at Wave 20 (24 lost); raising reserves to
  32 lives produced Wanderer WIN 22/40, Warden WIN 7/32, Nightmare LOSS at Wave 15 (14 cleared, boss at 26%).
- Full six-map balance report run: Wanderer 6/6 wins, Warden 6/6 wins, Nightmare 0/6 for reference bot (19/20 on I–IV,
  14/20 on V–VI). Recorded in EXPANSION_NOTES / QA report / ENGINE_NOTES.
- Added 7th E2E scenario covering the six-pass archive, sealed Deeper Dark, Cinderforge → Riven Sky unlock and both
  live runs; all 7 E2E and 72 unit tests pass; typecheck clean; build succeeds.
- Extended `scripts/capture.mjs` and recaptured 15 screenshots incl. Deeper Dark archive and new maps; updated README
  gallery/table/features for six maps.
- Final docs update, cleanup, commit and push (`map 6`). Original build + all three expansion maps complete.
## 2026-12-30 — Eight stability implementation checkpoints

DeepSeek advanced `dev/stability-and-improvements` from `main` (`2fa2d8b`) through `9981b57` (baseline/approval),
`64da85f` (save validation/recovery), `bdcf57c` (debug isolation), `50415e8` (CI and browser tooling),
`192e799` (shared 60 Hz), `fe6a136` (lazy renderer/HUD), `0a0496e` (backup transfer), and `97e06f5` (offline launcher).
Existing original/expansion history remains unchanged; see `docs/BASELINE.md` and `docs/evidence/` for the delegated evidence.

## 2027-01-01 — Hal independent stability review and continuity checkpoint

Verified the two remote heads and eight-commit ancestry; independently installed lockfile dependencies, tested and built the
exact implementation snapshot, reproduced 30/60 Hz results, validated sampled live state on all map/difficulty combinations,
and inspected the running production UI. Found a real active-run backup import overwrite, storage-failure false success / data
loss, nested dialog focus escape, phone-width overflow, and a red GitHub E2E run. See `docs/TEST-RESULTS.md` for detailed
results, `docs/NEXT-STEPS.md` for the single assigned task S09, and `AGENTS.md` for the checkpoint workflow. No game-code,
main-branch or deployment changes in this supervisor checkpoint.
