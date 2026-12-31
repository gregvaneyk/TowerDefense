# Frostfall — development and supervision rules

Greg is the owner and release approver. Hal is the primary development partner and independent reviewer; DeepSeek is the delegated implementation assistant. GitHub (`gregvaneyk/TowerDefense`) is the authoritative project record.

## Start here (every resumed session)

1. Read this file, `PROGRESS.md`, `docs/NEXT-STEPS.md`, `docs/TEST-RESULTS.md`, `README.md`, and the applicable engine, architecture, QA and evidence documents. The older build/expansion records describe historical checkpoints, not the current stability gate.
2. Run `git status --short --branch`, `git fetch origin`, `git log --oneline -12`, and `git ls-remote --heads origin`. Verify the remote branch SHAs against the latest recorded checkpoint. Stop and report unexpected divergence, uncommitted changes or a newer assignment; do not reset or overwrite someone else's work.
3. Work on `dev/stability-and-improvements` (or a specifically approved descendant branch). The reviewed implementation checkpoint is `97e06f55f44703612e52f20cb63c9ebc17641162`; main at review was `2fa2d8bd6d3f66a133ae79ee59af98a4e76add6d`. The current remote tip may contain newer documentation or completed tasks. Never work from a stale checkpoint blindly.
4. Only implement the single active task in `docs/NEXT-STEPS.md`. Audit, reproduce, make the smallest fix, test, record evidence, commit, push normally, report exact SHA and stop for Hal review. Update the task checklist and progress before committing. On transport failure record actual working-tree and remote status, completed checks and exact resume commands; never claim an unverified push.

## Non-negotiable constraints

- Preserve the original game and architecture: six campaign maps × 20 waves × three difficulties, six tower families and masteries, ten enemy types, three abilities, Endless, progression, saves, original art/audio and dark-fantasy identity.
- Preserve version-1 storage/backup compatibility (`frostfall.progress.v1`, `frostfall.settings.v1`, `frostfall.run.v1`, backup format/version). Add migration tests before any schema change. Never silently discard, downgrade or claim to have restored data that was not safely written.
- Keep engine pure (`src/game/`), rendering in `src/render/`, interface in `src/ui/`, persistence in `src/state/`, orchestration in `App.tsx`. Respect the contracts in `docs/ARCHITECTURE.md`. Reference timestep is `SIMULATION_STEP` (60 Hz); no speculative balance retuning or broad refactor.
- Install from the lockfile using Node >=22 and `npm ci --no-audit --no-fund`. Review dependency and script approvals per project; never weaken global npm security settings. Normal production builds must not expose the debug bridge. No external runtime calls or public deployment.
- No force-push, rebasing shared history, branch deletion, merge to `main`, public deployment or release without Greg's explicit approval. Do not change unrelated tracked files or remove historical evidence.

## Validation gate

Run the relevant regression test before/after, then `npm run typecheck`, `npm test`, `npm run build`, and appropriate `npm run test:e2e` projects and `npm run test:production`. Record the exact OS, Node/npm/browser versions, commands, exit statuses, test counts and failures. For engine/data changes rerun the full 18-case `npm run balance` at default 60 Hz. Verify GitHub Actions at the new SHA; all required checks must pass before release. If a browser, OS, or command is unavailable, record that as blocked/not run, not a pass. Evidence from another commit does not certify this one.

Use `docs/evidence/` for dated reproducible text evidence (no credentials or personal save data). `docs/TEST-RESULTS.md` distinguishes Hal's independent checks, DeepSeek's reported evidence and GitHub-hosted CI. Keep gameplay changes separate from supervisory documentation commits. Send Hal the commit SHA, changed files, tests, observed failures and residual risks, then await the next task. 
