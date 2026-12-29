# Expansion Notes — Three More Passes

The original build shipped with three passes (Frostgate Pass, The Sundered Reach, The Hollow Crown). This expansion adds
three more passes **one at a time**, each with its own handcrafted route, new original biome palette, map modifier
profile, balance pass, browser QA and its own commit/push. **All three are complete** (commits `889d0bb`, `111600f`, and
the Map VI commit in git log).

Working checklist (updated after each map):

| Map | Numeral | Biome | State |
| --- | --- | --- | --- |
| The Drowned Abbey | IV | Drowned — moonlit sea-green | ✅ complete — Map IV |
| Cinderforge | V | Ember — ash, basalt and lava | ✅ complete — Map V |
| The Riven Sky | VI | Astral — indigo, starlight and aether | ✅ complete — Map VI |

## Campaign integration

- Six passes will eventually be reached through the same unlock chain: clear a pass on any trial to unseal the next.
- The campaign's old three-card row could not hold six passes without pushing the council below the fold, so it now
  uses a **pass archive**: two pages of three cards ("The First Watch" = I–III, "The Deeper Dark" = IV–VI), with a
  compact archive switch above the cards. The selected pass/council, difficulty trials and Begin Vigil CTA remain in
  place; selecting a page selects its first pass. Sealed passes stay inert when clicked as cards; the archive switch
  may preview a sealed page, in which case the launch CTA is disabled ("Pass Sealed").
- Pass progress, records, unlocks and endless bests use the existing `MAP_ORDER`-driven storage, so existing profiles
  load cleanly with fresh records for the new passes. The title screen and campaign footer now count passes dynamically.
- The Field Manual and campaign biome labels are driven by `MAP_ORDER`, `MAPS`, `BIOME_LABEL` and `BIOME_ROAD`.

## Map IV — The Drowned Abbey

- **ID:** `drownedabbey`; **biome:** `drowned` (new); **unlock:** clear The Hollow Crown.
- **Route:** 65 path cells (~3,120 px): a tide-wrapped cloister loop from the west door, down a flooded nave, across
  the abbey causeways and out the east cloister. Eleven bridge groups carry the road across black water.
- **Terrain:** a new 32×18 layout with 282 buildable cells, large central water courts, side channels, an abbey
  garden, forests and ruins. Bridge auto-detection in the renderer lights up causeway lanterns.
- **Modifier profile:** `hpMult 1.26`, `speedMult 1.02`, 360 starting gold, 20 lives, label **Harrowing**.
- **Art:** new `drowned` palette in `src/render/palette.ts` (pearl snow, sea-green water, mossy pines, amber lanterns,
  sea-green/teal aurora) and matching `MINI_PALETTES.drowned` for campaign miniatures; labels "Drowned" / "Drowned
  causeway".
- **Balance (auto-player):** Wanderer **WIN 25/25**, Warden **WIN 14/20** (14 min sim), Nightmare **LOSS at Wave 20**
  with 19 cleared, 0/15 lives, final boss at 5%. This matches the established difficulty curve (Warden winnable,
  Nightmare a near-miss for the reference bot).
- **Verification:** `npm run typecheck` clean; 72/72 unit tests; 6/6 E2E; campaign archive measured at 1440×900,
  1280×720 and 1024×768 with no overflow; fresh profile shows Pass IV sealed on the Deeper Dark page, and with
  Frostgate/Sundered/Hollow Crown cleared the campaign auto-lands on page 2 with Pass IV unlocked and Begin Vigil
  enabled; began a live Drowned Abbey run (gold 360, lives 20); zero console/page errors.
- **Commit:** see `git log --oneline --grep "map 4"`.

### Files touched

`src/game/types.ts` (MapId/Biome), `src/game/maps.ts` (seed + MAP_ORDER), `src/game/engine.test.ts` (start-value
table), `src/render/palette.ts`, `src/ui/menu-art.tsx` (mini palette), `src/ui/screens.tsx` (biome labels, archive
pagination, dynamic pass counts, six-pip tier), `src/ui/screens.css` (archive styles), `src/ui/menu-manual.tsx` (copy),
`scripts/balance.ts` (`--map` filter), docs/PROGRESS/README/DEVLOG.

## Map V — Cinderforge

- **ID:** `cinderforge`; **biome:** `ember` (new); **unlock:** clear The Drowned Abbey.
- **Route:** 75 path cells (~3,600 px): a foundry zigzag from the west gate down the loading yard, across the great
  forge pit, through the slag channels and out past the cooling yard. Five bridge groups cross lava channels, including
  the long east causeway over the great furnace.
- **Terrain:** 306 buildable cells; central forge pit, four large lava fields, slag channels, furnaces, basalt ruins
  and charred pines. The open centre gives flexible build space but the fast route punishes thin coverage.
- **Modifier profile:** `hpMult 1.25`, `speedMult 1.04`, 400 starting gold, **26 lives**, label **Merciless**.
  The deep vaults give this foundry more reserve lives than the abbey; the route is longer and faster, and the bot
  finishes Warden on 3/26 — a knife-edge compared with the abbey's 14/20.
- **Art:** new `ember` palette (ash snow, black basalt, glowing lava channels in orange/gold, ember-and-violet
  aurora) + `MINI_PALETTES.ember`; labels "Cinder" / "Cinder forge". Lava is rendered by the existing water/bridge
  pipeline using the ember palette, so bridges read as forge causeways with lanterns.
- **Balance (auto-player):** Wanderer **WIN 33/33**, Warden **WIN 3/26** (16 min sim), Nightmare **LOSS at Wave 15**
  (14 cleared, 0/20; Pale Matriarch at 7%). Tuning history: initial `1.34 HP / 1.06 speed / 380 gold / 20 lives`
  lost Warden at Wave 20; `1.30/1.04/400/20`, `1.30/1.04/400/24`, `1.27/1.03/400/24`, `1.25/1.03/400/22` also lost
  Warden to accumulated boss/add leaks; the final `1.25 / 1.04 / 400 / 26` profile wins Warden with 3 lives, making
  Cinderforge the tightest Warden clear of the five passes while keeping Nightmare a step beyond.
- **Verification:** typecheck clean; 72/72 unit tests; 6/6 E2E; campaign page 2 measured at 1440×900, 1280×720 and
  1024×768 with two centred cards, page tabs "The First Watch"/"The Deeper Dark", no overflow; cleared-I–IV profile
  auto-lands on page 2 with Cinderforge selected and Begin Vigil enabled; started a live Cinderforge run
  (gold 400, lives 26); zero console/page errors; canvas mean colour confirms the warm ember palette.
- **Commit:** see `git log --oneline --grep "map 5"`.

### Files touched

`src/game/types.ts` (MapId/Biome), `src/game/maps.ts` (seed + MAP_ORDER), `src/game/engine.test.ts` (start-value table),
`src/render/palette.ts` (ember palette), `src/ui/menu-art.tsx` (ember mini palette), `src/ui/screens.tsx` (biome labels,
page-count attribute), `src/ui/screens.css` (centred 1-/2-card pages), `scripts/balance.ts` (`--map` filter restored
target to 14 after an experiment with 18 was worse for boss kills), docs.

## Map VI — The Riven Sky

- **ID:** `rivensky`; **biome:** `astral` (new); **unlock:** clear Cinderforge.
- **Route:** 81 path cells (~3,888 px), the longest pass: a high observatory road entering west, climbing the
  star-cloister, plunging down the central axis, crossing through the orrery and climbing out past the east spire.
  Four bridge groups span star-pools and the central chasm.
- **Terrain:** 278 buildable cells — the fewest of any pass — with three star-pools, a central chasm, broken
  observatory ruins, silent groves and a flooded western court. Strong chokepoints exist, but there is little room to
  scatter a weak watch.
- **Modifier profile:** `hpMult 1.33`, `speedMult 1.06`, 430 starting gold, **32 lives**, label **Mythic**.
  The deep wards of the sky-sanctum grant the most reserve lives, but this is the heaviest enemy health and speed
  profile in the game; the reference bot finishes Warden on 7/32 after losing stores to the early bosses and adds.
- **Art:** new `astral` palette (silver-lilac snow, indigo abyss, starlit cyan aether, magenta/cyan aurora and warm
  star-gold) + `MINI_PALETTES.astral`; labels "Astral" / "Riven sky".
- **Balance (auto-player):** Wanderer **WIN 22/40**, Warden **WIN 7/32** (25 min sim), Nightmare **LOSS at Wave 15**
  (14 cleared, 0/24; Pale Matriarch at 26%, Gravewarden 39%, Bone Tyrant 41%). Tuning history: initial
  `1.33/1.06/430/24` gave Wanderer 12/30 and Warden LOSS at Wave 20 (24 lost); raising the map's reserve lives to 32
  gives Warden a 7/32 clear while keeping Mythic the most punishing health/speed profile.
- **Verification:** typecheck clean; 72/72 unit tests; **7/7 E2E** (new six-pass archive scenario covers archive
  pages, sealed deeper dark, Cinderforge → Riven Sky unlock, both live runs); campaign page 2 with three cards measured
  at 1440×900, 1280×720 and 1024×768 with no overflow; live Riven Sky run started (430 gold, 32 lives), astral
  battlefield rendered; zero console/page errors.
- **Commit:** see `git log --oneline --grep "map 6"`.

### Files touched

`src/game/types.ts` (MapId/Biome), `src/game/maps.ts` (seed + MAP_ORDER), `src/game/engine.test.ts` (start-value table),
`src/render/palette.ts` (astral palette), `src/ui/menu-art.tsx` (astral mini palette), `src/ui/screens.tsx` (biome
labels), docs, screenshots, tests.

## Six-map final state

- **6 handcrafted maps:** 3 original + 3 expansion, all 20 waves, 4 bosses, 3 trials and Endless records each.
- **Unlock chain:** Frostgate → Sundered → Hollow Crown → Drowned Abbey → Cinderforge → Riven Sky.
- **Campaign archive:** page 1 "The First Watch" (I–III), page 2 "The Deeper Dark" (IV–VI); page tabs show unsealed
  counts; 1-/2-/3-card pages stay centred. Existing profiles keep all old records and simply gain empty new records.
- **Balance auto-player (final):** Wanderer 6/6 wins; Warden 6/6 wins; Nightmare 0/6 for the reference bot — it clears
  19/20 on the original three + Drowned Abbey (final boss at 0–7%) and 14/20 on Cinderforge + Riven Sky. Nightmare is
  intentionally a step beyond; see `docs/QA_REPORT.md` and `docs/ENGINE_NOTES.md`.
- **QA:** 72/72 unit tests, 7/7 Playwright E2E, production build + preview smoke, 15 screenshots in `docs/screenshots/`,
  zero console/page errors in all final browser runs.
