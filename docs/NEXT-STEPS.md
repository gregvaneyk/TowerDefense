# Frostfall — Stability queue and next checkpoint

Updated 2027-01-01 by Hal. This is the authoritative assignment queue following the independent review at `97e06f55f44703612e52f20cb63c9ebc17641162`. See [TEST-RESULTS.md](TEST-RESULTS.md) for evidence. Only the first task below is assigned now. Do not start subsequent items until Hal confirms the checkpoint.

## S09 — Repair confirmed active-vigil backup import overwrite (P0; assigned)

**Observed:** Using the built game in Firefox, start Frostgate, place a tower, pause, open Settings, import a valid backup containing a Sundered Reach saved vigil, and confirm. The title displays “Backup imported”, but `frostfall.run.v1` contains the old Frostgate run. `confirmImport` in `src/App.tsx` writes the imported state then reloads while the obsolete active-run autosave remains armed; `pagehide`/`visibilitychange` can save the old state over the imported run. Also `applyBackup` in `src/state/backup.ts` calls `saveRun(state)`, rewriting the backup's original `savedAt` despite the comment promising to preserve it.

**Purpose:** Make a confirmed import survive reload with exactly the imported (or absent) saved vigil, from game Settings as well as title/campaign, without losing the user's previous vigil. Do not redesign backup format or gameplay.

### Acceptance checklist (DeepSeek to update, then Hal independently verifies)

- [ ] Fetch the latest stability branch; read AGENTS.md, tests and evidence. Reproduce the active-vigil overwrite before fixing it; use separate synthetic profiles and backups, not Greg's real saves.
- [ ] Add a regression E2E test: active Frostgate run (place a tower), pause -> Settings -> import valid Sundered Reach saved run; confirm and wait for reload; verify `Continue Vigil`, imported map/difficulty/state and pre-import copy of the old Frostgate run. Continue and verify imported state is playable. Assert no page errors. Use real UI and inspect storage; do not rely solely on debug finish shortcuts.
- [ ] Add a second active-run scenario importing a valid backup with `savedRun: null`: old run must not reappear after reload; previous run retained in pre-import copy. Cancel leaves active run and storage intact; a rejected import must not disable normal autosave. Ensure the latest active run is captured before successful replacement, without re-saving stale state after replacement.
- [ ] Preserve imported `savedAt` for a valid imported saved run (unit test); preserve schema v1, clear transient events as intended. Do not change engine, data, maps, or rendering.
- [ ] Keep normal pause/leave/reload/auto-save behavior unchanged; existing unit and E2E tests remain intact. Verify the new tests fail on the reviewed implementation and pass with the fix. Run typecheck, unit, build, applicable browser tests and production verification; report any failures/limitations with exact evidence.
- [ ] Record before/after evidence in `docs/evidence/`, update this checklist, `PROGRESS.md` and `docs/TEST-RESULTS.md`, commit only the fix/tests/checkpoint docs, and fast-forward push to `dev/stability-and-improvements`. Verify remote SHA. Stop; report SHA, commands/results, changed files and residual risks. No merge to main.

**Scope boundary:** The separate storage-write failure/rollback defect below remains a release blocker; do not claim it fixed by shutting down old autosave. If S09 cannot be implemented safely without a narrowly related storage change, document the reason and keep changes minimal; do not proceed to unrelated tasks.

## Queued, not assigned

| Priority | Task | Evidence / gate |
| --- | --- | --- |
| P0 | S10 — Fail closed on import storage failure | Inject failures for backup write, each destination write/removal/readback; retain raw original or verified recovery copy; no false success or misleading “nothing changed”; handle partial rollback and recovery explicitly. `preserveRecovery` must not claim a backup exists when it could not be stored. |
| P0 | S11 — Restore green integrated CI | Latest [run 52835366056](https://github.com/gregvaneyk/TowerDefense/actions/runs/52835366056) fails E2E; recover actual failed test/log/artifact, reproduce, fix root cause rather than skipping tests. Local Firefox and WebKit pause/resume assertions failed after fixed 450 ms wait; separate observation proved time resumed in both engines. Investigate timing sensitivity without weakening assertions. CI uses Ubuntu Node 22 and Chromium/Firefox only; prefer Playwright-managed binaries on CI, validate production browser smoke. Extend Windows/WebKit coverage as a separately confirmed subtask. |
| P1 | S12 — Keyboard modal focus | Production Firefox Tab leaves import confirmation and focuses Settings behind it; full Firefox E2E Cancel-by-Enter also fails at line 617. Reuse existing top-layer modal/focus-trap behavior; verify Tab, Shift+Tab, Escape, cancel and focus restoration. |
| P1 | S13 — Offline launcher + save origin | Native Windows fresh-build and existing-dist smoke, Linux Mint smoke, explicit port conflict behavior; prevent silent apparent loss of saves when origin/port changes. `spawnSync('npm.cmd', ...)` without shell is a Windows build-path compatibility risk, not yet verified on Windows. |
| P1 | S14 — Responsive and touch play | Confirmed 390×844 game overflow (document width 523 px, clipped top-bar controls). Fix in small layout changes; visible cancel-placement control, touch and keyboard workflow, viewport 390×844 / 768×1024 / 1024×768 / 1440×900 without breaking desktop. Keyboard-only battlefield placement/aiming is not yet implemented (canvas is pointer-driven). |
| P2 | S15 — Performance and visual polish | Repeat comparable production perf probe at latest SHA and same hardware; lazy entry bundle is smaller but total JS is not; keep original atmosphere. Sighted review of all maps and meaningful input/reduced-motion coverage; no style overhaul. |
| P2 | S16 — Documentation consistency | Update current README/QA/architecture/engine tables with canonical 60 Hz, command spelling, supported browsers, launcher and backup/recovery behavior; preserve historical 30 Hz tables. |
| P2 | S17 — Human balance validation | Play full Warden and Nightmare runs, especially Cinderforge/Riven Sky. Bot results are not evidence that Nightmare is impossible. No tuning absent playtest evidence and explicit assignment. |

## Release gate (not met)

- [x] Exact historical implementation checkpoint and base recovered; all eight commits present.
- [x] Independent dependency install, typecheck, 123 unit tests, production build, full 18-case 60 Hz bot baseline.
- [x] Independent production Firefox title/campaign/game boot and initial static asset debug scan.
- [ ] Save-import and failure-handling P0 regressions resolved, independently verified, and legacy saves retained.
- [ ] Latest commit green browser CI, production smoke, Chromium/Firefox/WebKit evidence and Windows/Linux launcher verification.
- [ ] Owner-approved release review; no merge, release or deployment without permission.
