# Timestep sensitivity — 30 Hz vs 60 Hz reference bot

The original balance script stepped the simulation at 1/30 s while the browser game runs at 1/60 s. The reference
player now uses the shared `SIMULATION_STEP` (`src/game/simulation.ts`), and `scripts/balance.ts --hz=30` reproduces
the old behaviour for comparison. Raw logs: `baseline-balance-30hz.txt`, `balance-60hz.txt`.

| Map | Warden 30 Hz | Warden 60 Hz | Nightmare cleared 30 Hz | Nightmare cleared 60 Hz |
| --- | --- | --- | --- | --- |
| Frostgate Pass | 20/20 | 20/20 | 19/20 | 19/20 |
| The Sundered Reach | 20/20 | 20/20 | 19/20 | 19/20 |
| The Hollow Crown | 18/18 | 18/18 | 19/20 | 19/20 |
| The Drowned Abbey | 14/20 | **20/20** | 19/20 | 19/20 |
| Cinderforge | 3/26 | 3/26 | 14/20 | **19/20** |
| The Riven Sky | 7/32 | **2/32** | 14/20 | 14/20 |

## Findings

- **All six Wanderer and all six Warden campaigns complete at 60 Hz**; 60 Hz matches the independent review's table
  exactly (Warden lives 20/20, 20/20, 18/18, 20/20, 3/26, 2/32; Nightmare cleared 19/19/19/19/19/14).
- The timestep is **not cosmetic for close fights**: Drowned Abbey Warden moves from 14/20 to 20/20, Riven Sky Warden
  from 7/32 to 2/32, and Cinderforge Nightmare from 14/20 to 19/20 cleared. Fixed-step attack cooldowns, DoT tick
  boundaries, status expiry and ability timing land differently when the step changes.
- **No balance changes were made for Nightmare** as a result of the bot's results; the campaign/economy/tower data is
  unchanged. The reference bot remains at most 14 towers and is a floor for human play, not a proof that Nightmare is
  unwinnable. The 60 Hz data is now the canonical baseline for any future tuning.
- `npm test` includes a deterministic fixed-step replay test (same state stepped twice at `SIMULATION_STEP` is
  bit-identical) and `saveValidation.test.ts` proves save → JSON → validate → resume is bit-identical for 600 more
  steps. Both use the same 1/60 s step as the app.
- The app's animation loop still accumulates real frame time and runs up to `MAX_FRAME_STEPS` (12) fixed steps per
  frame at speed 1×/2×/3×; `stepGame` internally tolerates larger dt by sub-stepping at ≤1/30 s for lag protection.
