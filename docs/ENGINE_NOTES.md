# Engine Notes

`src/game/engine.ts` is the deterministic, DOM-free simulation behind Frostfall. The public surface is the one
described in [ARCHITECTURE.md](ARCHITECTURE.md), with a few implementation conventions worth knowing.

## API surface

```ts
createGame(config)
stepGame(state, dtSeconds)           // fixed-step friendly; clamps/sub-steps large dt
continueEndless(state)
canPlaceTower(state, type, cellX, cellY)   // pure query
placeTower(state, type, cellX, cellY)
upgradeTower(state, towerId, mastery?)     // 1→2→3→mastery (level 4)
sellTower(state, towerId)            // refunds floor(totalSpent * 0.7)
setTargeting(state, towerId, mode)
startNextWave(state)                 // prep only; pays ceil(prepTimer) early-call gold
castAbility(state, abilityId, x?, y?)
getTowerStats(state, tower)
getTowerAt(state, x, y) / getTowerAtCell(state, cellX, cellY)
drainEvents(state)                   // returns + clears queued GameEvents
getSellValue(tower)
```

All state is plain JSON: enemies, towers, pending Starfalls, spawn queue, ability cooldowns, statistics and events all
round-trip through `JSON.parse(JSON.stringify(state))`. The app autosaves that state (minus transient events) and resumes
it directly.

## Conventions & decisions

- **Time** is `state.time` in seconds; every status and cooldown is compared to it. The app drives 60 Hz logic via
  `stepGame(state, 1/60)`; the engine tolerates up to 0.25 s per call and integrates internally in ≤ 1/30 s sub-steps.
- **Failed commands** return `{ ok: false, error }` *and* push an `error` event so audio/telemetry can react.
  `canPlaceTower` is pure and never pushes events. Errors are short, player-readable strings (e.g. `Not enough gold`,
  `Choose a mastery`, `Tower is already at its mastery`).
- **Purity**: no `Date.now()`, `Math.random()`, timers, DOM or module-level mutable state. Crit rolls use a tiny integer
  hash of `(tower.id, attackCounter, enemy.id, shots)`, so results replay identically and each target of a Windrunner
  volley crits independently.
- **Waves**: `wave` starts at 1. During prep it is the upcoming wave; during combat the current one; after victory it
  stays 20. First prep is `START_PREP_TIME` (30 s), later prep `BETWEEN_PREP_TIME` (12 s). Calling early pays
  `ceil(prepTimer)` gold. Wave-clear bonus is `25 + 7×wave`.
- **Score**: kill score = `bounty×5 + wave×3` (bosses add 500); wave clear = `wave×100`; victory bonus = `2000 + lives×100`;
  all multiplied by the difficulty's `scoreMult` and rounded per addition.
- **HP scaling**: `def.hp × 1.085^(wave−1) × map.hpMult × difficulty.enemyHpMult`; endless uses
  `1.085^19 × 1.14^(wave−20)`. Speed = `def.speed × map.speedMult × difficulty.enemySpeedMult`.
- **Damage pipeline**: physical ← armor, magic ← effective ward (after ward shred), true ignores both; then curse
  amplifies all sources. Burn/poison DoTs deal true damage and respect curse. Event amounts are rounded/display-friendly
  while HP and stats keep full precision; `damageDealt` and `tower.damageDone` count actual HP removed.
- **Masteries**: `upgradeTower` ignores the mastery argument below level 3; from level 3 a mastery (`'a' | 'b'`) is
  required and uses that mastery's cost. Selling refunds 70% of everything invested (levels + mastery).
- **Windrunner**, **Soulreaper** and other special effects are implemented exactly as written in `src/game/data.ts`:
  extra volley arrows at 70% with independent crits, execute for non-bosses at/below 12% after the direct hit,
  plague spread to up to four nearby enemies on death, Ward auras not stacking, etc.
- **Auras**: a non-ward tower receives the single strongest covering Runeward aura (highest `damagePct`; ties by
  radius). Ward towers cannot buff one another and never fire.
- **Targeting**: recomputed for each shot — `first` = greatest `distance`, `last` = least, `strong` = highest current
  HP, `near` = closest world distance. Ties resolve to lower enemy id.
- **Bosses**: `summonAt` thresholds trigger once each (descending); adds spawn 30–40 px behind the boss; `enrageAt`
  triggers once and multiplies speed; regeneration and heal aura are continuous. Acolyte/Matriarch heals only
  non-bosses, use the strongest heal aura, never stack, and do not heal the healer itself. Bosses are immune to
  execute and are not healed by heal auras.
- **Starfall** is scheduled as a `PendingStrike` and resolves after 0.65 s even if the caster changes target; the
  ability is charged immediately. Rally sets `rallyUntil = time + 9`, and effective fire rate includes +40% while
  active. `getTowerStats` reports buffed damage/range/fire rate, aura buff percentages and `rallyActive` so the HUD
  never needs to duplicate aura logic.
- **Endless**: only Wave 20 can trigger victory. From victory, `continueEndless` moves to wave 21, prep 12 s, same
  gold/lives/score. Endless waves cycle the Wave 16–20 patterns (boss every fifth) with escalating HP.
- **Events**: every enemy death/leak emits exactly once. DoT damage-number events are quantised to a ≈0.25 s grid
  (~4/s) so 100 enemies can't flood the renderer/audio; DoT HP loss itself remains continuous.

## Tests

`src/game/engine.test.ts` — **42 tests**, all passing with `npx vitest run src/game/engine.test.ts`:

- creation formulas for all map × difficulty combos, endless start, unknown configs;
- placement validation (path, obstacles, out-of-bounds, occupied, gold), pure `canPlaceTower`, query helpers, event queue;
- upgrade walk 1→2→3→mastery, costs, stats, error events, sell refunds, targeting modes and tie-breaks;
- armor / ward / curse / true damage / overkill stats / execute thresholds / boss immunity / DoT behaviour and stacking;
- all six families and both masteries (ranger crits and Volley, mortar splash/burn/Dragonfire/Siegebreaker, frost
  chill/stun/Shatter, chain lightning, hex curse/plague/execute, Runeward auras and non-stacking);
- all four bosses' summons, enrage, heal aura and regeneration; abilities; wave flow, early call, victory/defeat,
  endless; JSON round-trip and deterministic replay.

`src/state/storage.test.ts` adds **7 tests** for persisted progress, settings clamping, corrupt JSON, run save/resume,
record keeping and unlocks. `src/audio/audio.test.ts` adds **23 tests** for the audio layer (mapping, throttling,
fallback).

## Balance report

`npm run balance` runs a headless "competent player": high-coverage placements, mixed tower roster, cheapest-first
upgrades, boss-focused targeting on boss nights, abilities on clusters/bosses, early wave calls. Latest results:

| Map | Wanderer | Warden | Nightmare |
| --- | --- | --- | --- |
| Frostgate Pass | WIN — 25/25 lives | WIN — 20/20 | LOSS at Wave 20 — 19 cleared, 0/15; King 6% |
| The Sundered Reach | WIN — 25/25 | WIN — 20/20 | LOSS at Wave 20 — 19 cleared, 0/15; King 7% |
| The Hollow Crown | WIN — 23/23 | WIN — 18/18 | LOSS at Wave 20 — 19 cleared, 0/14; King 0% |
| The Drowned Abbey | WIN — 25/25 | WIN — 14/20 | LOSS at Wave 20 — 19 cleared, 0/15; King 5% |
| Cinderforge | WIN — 33/33 | WIN — 3/26 | LOSS at Wave 15 — 14 cleared, 0/20; Matriarch 7% |
| The Riven Sky | WIN — 22/40 | WIN — 7/32 | LOSS at Wave 15 — 14 cleared, 0/24; Matriarch 26% |

The bot wins every Wanderer and Warden run on all six passes. Warden margins tighten across the new passes (Drowned
Abbey 14/20, Cinderforge 3/26, Riven Sky 7/32); Nightmare is intentionally a step beyond — the reference bot reaches
the final boss on I–IV (0–7% health remaining) and is stopped at Wave 15 on V–VI. A human who focuses the boss sooner,
concentrates upgrades and times cooldowns can go further. Expansion details and per-map tuning histories are in
`docs/EXPANSION_NOTES.md`; the balance baseline is Warden.

### Tuning history (for future maintainers)

- Boss leak values (original build): Gravewarden 6→5, Bone Tyrant 7→6, Pale Matriarch 8→7, Hollow King 20→12.
- Boss HP (original build): Gravewarden 2500→2300, Bone Tyrant 5200→4600, Pale Matriarch 7800→6600, Hollow King 14500→11200.
- Nightmare (original build): HP 1.34→1.28, speed 1.08→1.05, gold 0.95→0.97, lives 0.70→0.75, score 1.65→1.60.
- Before the original Warden fixes the bot lost all three original Warden runs on the final boss; after them it won all three.
- Expansion IV: `drownedabbey` — hp 1.26, speed 1.02, gold 360, lives 20 (Warden 14/20; Nightmare Wave 20, King 5%).
- Expansion V: `cinderforge` — initial 1.34/1.06/380/20 lost Warden; tuned through 1.30/1.04/400/20,
  1.30/1.04/400/24, 1.27/1.03/400/24, 1.25/1.03/400/22; final 1.25/1.04/400/26 gives Warden 3/26, Nightmare Wave 15.
- Expansion VI: `rivensky` — initial 1.33/1.06/430/24 gave Wanderer 12/30 and Warden loss at Wave 20; final reserves 32
  give Wanderer 22/40, Warden 7/32, Nightmare Wave 15.
- Bot experiment: raising the auto-player target from 14 to 18 towers was worse for boss kills (fewer masteries) and
  was reverted; the reference bot stays at max 14 towers.

## Known limits

- The simulation does not model flying enemies or dynamic maze pathing; maps are fixed-route tower defense with
  free placement on buildable terrain (the Warcraft III custom-map inspiration is in the waves/bosses/hero abilities).
- Successive repairs to `engine.ts` by different agents are covered by tests; the current implementation passes
  all 42 tests and a full auto-play on every map/difficulty.
