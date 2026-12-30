# Baseline Audit — 2026-12-30

Recorded before any stability changes, on branch `dev/stability-and-improvements` created from `main` at
`2fa2d8bd6d3f66a133ae79ee59af98a4e76add6d` (the commit reviewed by the independent reviewer). Working tree was clean.
Raw evidence is in `docs/evidence/baseline-*`.

## Environment

- Windows 11 host (workspace on Google Drive), PowerShell, Node `v26.15.0`, npm `11.21.3`, Git `2.56.1`.
- System Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe`; no Playwright-managed browsers installed;
  Firefox not installed on the host at baseline.
- Vite 8.4.6, React 19, TypeScript 7.1.2, Vitest 5.1.2, Playwright 1.66.1.

## Baseline commands and results

| Check | Command | Baseline result |
| --- | --- | --- |
| Clean HEAD | `git status`, `git rev-parse HEAD` | clean, `2fa2d8b`, branch `dev/stability-and-improvements` created |
| Typecheck | `npm run typecheck` | ✅ 0 errors (`docs/evidence/baseline-typecheck.txt`) |
| Unit tests | `npm test` | ✅ 72/72: engine 42, storage 7, audio 23 (`baseline-unit.txt`) |
| Production build | `npm run build` | ✅ built; JS **852.04 kB** (gzip 246.14 kB), CSS **257.86 kB** (gzip 85.05 kB); Vite chunk-size warning (`baseline-build.txt`) |
| E2E | `npm run test:e2e` | ✅ 7/7 Chromium (system Chrome), 1.2 min (`baseline-e2e.txt`) |
| Balance (30 Hz script) | `npm run balance` | ✅ 6/6 Wanderer wins, 6/6 Warden wins; Nightmare 19/20 on I–IV and 14/20 on V–VI (`baseline-balance-30hz.txt`) |
| Production performance probe | `node scripts/perf.mjs --out=docs/evidence/baseline-perf.json` against `vite preview :4174` | title ready **273 ms**, campaign ready **321 ms**, game board visible **1133 ms**; 4 requests, transfer **1,125,873 B**; 1 JS (852,344 B) + 1 CSS (258,168 B) + fonts/favicon (`baseline-perf.json`) |

### Baseline balance details (30 Hz reference script)

| Map | Wanderer | Warden | Nightmare |
| --- | --- | --- | --- |
| Frostgate Pass | WIN 25/25 | WIN 20/20 | LOSS W20 — 19 cleared, 0/15 |
| The Sundered Reach | WIN 25/25 | WIN 20/20 | LOSS W20 — 19 cleared, 0/15 |
| The Hollow Crown | WIN 23/23 | WIN 18/18 | LOSS W20 — 19 cleared, 0/14 |
| The Drowned Abbey | WIN 25/25 | WIN 14/20 | LOSS W20 — 19 cleared, 0/15 |
| Cinderforge | WIN 33/33 | WIN 3/26 | LOSS W15 — 14 cleared, 0/20 |
| The Riven Sky | WIN 22/40 | WIN 7/32 | LOSS W15 — 14 cleared, 0/24 |

## Baseline defects / gaps confirmed

1. **`loadSavedRun()` validates only shape/version/map/difficulty/phase and two arrays.** A save without `abilities`
   (or with missing/NaN-like/invalid nested fields) is accepted; `stepGame`/the HUD then throws. Corrupt progress/settings
   silently fall back to defaults and can be overwritten without a recovery copy.
2. **Production debug bridge exposed.** `window.__FROSTFALL__` (startGame, finish, getState, getProgress, getSavedRun)
   exists in the production preview (`baseline-perf.json`: `"debugBridge": true`). State-changing and forced-outcome
   helpers must only exist in explicitly enabled dev/test builds.
3. **No CI.** No `.github/workflows`; nothing runs typecheck/unit/build/E2E automatically.
4. **npm esbuild warning.** `npm install-scripts ls` reported `esbuild@0.28.2 (postinstall: node install.js)` as
   unreviewed. Resolved during baseline by project-scoped `npm install-scripts approve esbuild`, which adds
   `"allowScripts": { "esbuild@0.28.2": true }` to `package.json` (no global security setting changed).
5. **Timestep mismatch.** `src/App.tsx` uses a private `STEP = 1 / 60`; `scripts/balance.ts` uses `DT = 1 / 30`; engine
   docs mention 1/60. No shared constant. Reference balance must run at 60 Hz and timestep sensitivity must be measured.
6. **Cross-platform browser tooling.** `playwright.config.ts`, `scripts/capture.mjs` hard-code Windows Chrome/Edge
   paths and only run Chromium; `scripts/capture.mjs` is Windows-centric. Linux Mint/Firefox/WebKit unverified.
7. **Monolithic bundle.** 852 kB single JS / 258 kB single CSS; gameplay renderer and HUD load on the title screen
   even though they are only needed after "Begin Vigil". No code splitting.
8. **Player QoL gaps.** No save export/import; first-watch coach is four short static steps; touch users have no
   visible cancel-placement control (right-click/Esc only); mobile/small viewport layout is untested below 900 px;
   no cross-platform one-command launcher; no documented future roadmap/changelog/agent instructions.
9. **Documentation drift.** `PROGRESS.md` "Last verified results" still says 6/6 E2E and 11 screenshots; README has a
   literal `\n` in a feature bullet and claims Chrome-only tooling; docs lack AGENTS/NEXT-STEPS/CHANGELOG/FUTURE.

## Preserved baseline

- All existing tests, screenshots, docs, git history and branches preserved. No force-push, no deployment, no merge to
  `main`. Development happens on `dev/stability-and-improvements`; incremental commits are pushed to that branch.
