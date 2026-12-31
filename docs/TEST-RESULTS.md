# Independent stability audit — 2027-01-01 (Hal)

**Decision: HOLD the stability branch; do not merge or release.** This audit tests implementation commit
`97e06f55f44703612e52f20cb63c9ebc17641162`, not an unverified later commit. Main was
`2fa2d8bd6d3f66a133ae79ee59af98a4e76add6d`. GitHub compare confirmed 8 ahead, 0 behind, 40 changed files;
no additional remote branches/commits at audit start. No game assets, engine, content or code changed in this doc checkpoint.

## Provenance and environment

GitHub connector retrieved the recursive tree (SHA `293dc7fca3e87354d2de1edda793d27d7bedbb4b`) at the exact implementation
SHA and all 111 non-PNG tracked text files. Every downloaded text blob matched its Git blob SHA with `git hash-object`.
Historical PNGs were preserved in GitHub, not downloaded or counted as Hal-reviewed; independent new screenshots were captured
from the running app. Direct git HTTPS clone failed certificate verification; no TLS bypass. Linux Debian 13 (not Mint),
Node 24.24.0/npm 11.21.3; lockfile installation worked. Playwright 1.66.1, Firefox 162.0.1, WebKit 27.2. No native Windows host.
No real user saves were touched. All tests used disposable profiles, mocks or fixtures.

## Independent check results

| Check / command | Actual result |
| --- | --- |
| `npm ci --no-audit --no-fund` (bounded fetch options) | PASS, exit 0, 55 packages installed in 9 s. No global security changes. |
| `npm run typecheck` | PASS, exit 0, no errors. |
| `npm test` | PASS, exit 0, 123/123 tests across 6 files, 722 ms. Includes legacy progress, corrupt payloads, save/resume deterministic replay, backup normal-path tests, shared fixed-step test; missing failure injection and active-run import regression tests. |
| `npm run build` | PASS, exit 0, Vite 8.4.6. JS entry 519.55 kB (gzip 154.03), GameCanvas 242.78 (gzip 73.86), HUD 120.68 (gzip 28.61); CSS entry 188.19 kB, HUD 76.02, renderer 0.46. Entry JS ~39% smaller than 852.04 kB historical single entry; total JS ~883.01 kB, not a total-size reduction. A new same-environment perf benchmark is pending. |
| Production static scan | PASS: no `__FROSTFALL__` in any of the built JS files. Normal build only (explicit debug opt-in not tested). |
| `npm run test:production` (original script) | BLOCKED: `/usr/bin/chromium` wrapper exists but `/usr/lib/chromium/chromium` is missing; browser launch exit 127. Playwright Chromium download rejected with HTTP 403. This is an audit environment limitation, not a proven application bug. |
| Independent production Firefox browser check | PASS: built `dist/` via `scripts/launch.mjs`, real UI title → campaign → game, canvas and player controls work; the debug global was absent on all three screens in each viewport, zero page/console errors and failed/HTTP error requests before import. Found separate import overwrite and accessibility/layout bugs below. |
| Linux launcher `sh play.sh --no-open --port=4187` | PASS with existing real `dist/`: root HTTP 200, all 32 built assets downloaded byte-identically, HEAD 200 empty body, missing JS 404, POST 405, nosniff. Node static server loopback. Repo mode of `play.sh` is 100755. Fresh-build path also PASS: temporarily moved generated dist aside, launched `sh play.sh --port=4193 --no-open`; built automatically and served HTTP 200, then restored original generated dist. Default browser opening and Mint itself not independently exercised. |
| Windows launcher | NOT RUN (no Windows host). Source review: `cd /d` wrapper; no-dist `spawnSync('npm.cmd', ...)` without shell is a platform risk; verify fresh build on Windows. Auto-port fallback changes localStorage origin, a separate UX risk. |
| `npm run balance` | The tsx CLI IPC socket was sandbox-blocked (EPERM). Equivalent direct TS loader `node --import tsx scripts/balance.ts` PASS: all 18 exact reported outcome/lives/gold/score/masteries/time/leaks/boss minima rows match. `node --import tsx scripts/balance.ts --hz=30` PASS: exact historical comparison rows match. |
| Valid live state sweep | PASS, 19,339 JSON-round-tripped active snapshots, all 18 cases, ~1 sample/simulation second. Observation-only local copy of the balance script added `validateGameState(JSON.parse(JSON.stringify(state)))` after `drainEvents` once per integer simulation second, prep/combat only. Does not prove every possible player or arbitrary Endless state. |
| Visual / basic input | Sighted 1440×900 title, campaign and game screenshots; 1024×768 game looks usable; at 390×844 top-bar controls clipped (523 px scrollWidth). Real Firefox tower placement hotkey/click and pause/settings worked; import focus escape confirmed. No full screen-reader or touch certification. |

### Full 60 Hz campaign balance (independent reproduction)

| Map | Wanderer lives | Warden lives | Nightmare waves cleared |
| --- | --- | --- | --- |
| Frostgate Pass | 25/25 | 20/20 | 19/20 |
| The Sundered Reach | 25/25 | 20/20 | 19/20 |
| The Hollow Crown | 23/23 | 18/18 | 19/20 |
| The Drowned Abbey | 25/25 | 20/20 | 19/20 |
| Cinderforge | 33/33 | 3/26 | 19/20 |
| The Riven Sky | 22/40 | 2/32 | 14/20 |

12 wins, 6 losses for the reference strategy, exactly as reported. Engine, map and game data files are unchanged from main
in the compare; App and balance import the shared `SIMULATION_STEP = 1/60`. Historical 30 Hz margins differ; no basis for
speculative tuning. Raw independent output: [60 Hz](evidence/hal-balance-60hz-2027-01-01.txt), [30 Hz](evidence/hal-balance-30hz-2027-01-01.txt), [snapshot sweep](evidence/hal-save-sweep-2027-01-01.txt).

## Browser test matrix (independent)

The branch currently defines **nine** scenarios per project. Browser suites were run from the hash-verified source (dev server, no edits to tracked tests). The environment has a broken Chromium wrapper and blocked managed Chrome download; Firefox/WebKit managed engines downloaded from the Playwright-provided fallback. WebKit default dependency validation complained about unavailable `libgtk-4-1`/`libgraphene-1.0-0`; explicit `webkit.executablePath()` launched successfully, so the second run used an audit-only config importing the original config and overriding only WebKit launch executable path + distinct output directory. No tracked configuration changed.

| Project | Actual result | Notes |
| --- | --- | --- |
| Chromium | BLOCKED, 9 launch failures | `/usr/bin/chromium` points to missing binary; attempted managed install returned 403. No test bodies ran. |
| Firefox | **7/9 passed, 2 failed** | Command `PW_WEBKIT=1 npm run test:e2e -- --project=firefox --project=webkit --workers=2`; Firefox scenarios completed. Initial WebKit cases blocked at launch (missing dependencies). |
| WebKit | **8/9 passed, 1 failed** | Retry `PW_WEBKIT=1 npm run test:e2e -- --config=hal-playwright.config.ts --project=webkit --workers=1`, with explicit installed executable. Includes new backup transfer scenario. |

Both browsers passed title/manual/settings/campaign, actual Wave 1 tower build/clear/autosave/resume, tower inspector, victory/Endless/unlock/retry, comfort/reset, six-pass expansion progression, and corrupt-run recovery/download/fresh game. Firefox failed the ninth transfer scenario; WebKit passed it. Failures:

- Both browsers, `tests/game.spec.ts:292`: after closing pause and a fixed 450 ms wait, simulation time was unchanged. Firefox 0.19999999999999998 s, WebKit 0.2833333333333333 s (expected greater than each). Independent condition-based repeat observed time truly frozen during pause and advancing after Escape in each engine; Firefox 0.2 -> 0.5, WebKit 0.2 -> 0.3 seconds. This suggests timing/load sensitivity but does not prove root cause or remote CI failure cause. Retain assertions and investigate reproducibility.
- Firefox `tests/game.spec.ts:617`: pressing Enter after verifying focused Cancel in import confirmation did not dismiss the modal; expected zero `.ff-import-dialog`, observed one for 12 s. Separately verified keyboard focus escape in the production UI (see S12). Do not remove keyboard intent from tests.
- Independent production Firefox **title** Settings import via actual pointer cancel/confirm: Cancel left no run; valid import persisted Sundered Reach/Wanderer, Frostgate best score 5432, and Continue Vigil rendered imported board with debug bridge absent. Original savedAt 123456 was changed to 1798756741578, confirming timestamp mismatch independently of active-run autosave. In-game import still fails S09.

No full browser certification yet. Raw summaries and exact assertions are in `docs/evidence/hal-browser-results-2027-01-01.txt`.

## GitHub-hosted CI (observed independently via GitHub metadata, not local results)

[Run 52835366056](https://github.com/gregvaneyk/TowerDefense/actions/runs/52835366056), exact reviewed head, completed **failure**.
[Job 163555243338](https://github.com/gregvaneyk/TowerDefense/actions/runs/52835366056/job/163555243338), Ubuntu Node 22:
checkout, setup, lockfile install, strict TypeScript, unit tests, production build and browser install succeeded;
Chromium + Firefox E2E failed; production bundle verification skipped; failure artifact upload succeeded.
Previous four CI runs were cancelled. Failure artifact `playwright-evidence-node-22` ID 18286944326, 9,031,924 bytes,
expires 2027-01-13 23:33:18 UTC. Connector did not expose job logs or ZIP download; precise remote failing assertion(s)
not yet recovered. Do not assume local and remote failures have the same cause. CI matrix is browser engines on Linux,
not Windows/macOS OS coverage and does not run WebKit by default.

## DeepSeek-reported evidence (not claimed as current independent passes)

- `docs/BASELINE.md` and `docs/evidence/baseline-*` describe historical main: 72/72 units, 7 Chromium E2E,
  one 852.04 kB JS chunk, production debug bridge exposed, 30 Hz reference balance.
- `e2e-chromium-after-split.txt`, `e2e-firefox.txt`, `e2e-webkit.txt` each record 8 passing tests **before** the final
  ninth backup-transfer scenario existed; not sufficient to certify latest integrated commit. Production proof JSON reports
  debug bridge absent, real UI boot and no errors. Hal independently reproduced build/Firefox runtime proof, not the exact
  Chromium verifier.
- Baseline performance 273 ms title/321 campaign/1133 game and 1,125,873 B transfer versus after-split 192/391/1471 ms
  and 782,180 B transfer (different stage, local DeepSeek probes). Title improved but campaign/game ready times increased;
  no claim of new independent timing or general speedup. Current bundle sizes reported above.

## Confirmed regressions, priorities and next action

Full synthetic repros, exact observations and source references are in [hal-reproductions-2027-01-01.md](evidence/hal-reproductions-2027-01-01.md).

1. **P0 S09 active-vigil import overwritten on reload** (production Firefox): imported Sundered Reach but actual stored
   run remained Frostgate after success, because stale pagehide autosave runs when old state is still active. Imported
   savedAt also rewritten by storage helper. First delegated checkpoint; regression tests with imported run and null run.
2. **P0 S10 fail-closed persistence** (independent mock): all-write failure returns ok; backup-write failure still replaces
   existing data; settings-write failure returns ok with partial state; corrupt run recovery write failure followed by clear
   discards both original and recovery. Must not claim guaranteed backup or successful import with failed writes.
3. **P0 S11 CI red**: resolve actual failing tests with evidence; do not suppress tests or mistake historical reports for current.
4. **P1 S12 focus escape** (production Firefox): Tab / Shift+Tab leave the import alertdialog for parent Settings despite
   initially focusing Cancel. Reuse established modal layers.
5. **P1 S13 launcher**: Windows fresh-build and Linux Mint testing outstanding; preserve stable origin, document port change.
6. **P1 S14 small-screen/accessibility**: 390×844 horizontal overflow; no visible placement cancel for touch, no keyboard-only
   battlefield placement/aiming. Not a wholesale redesign. Desktop style should stay.

Full current task queue in [NEXT-STEPS.md](NEXT-STEPS.md). Do not merge without independently verifying P0 and release gate.
