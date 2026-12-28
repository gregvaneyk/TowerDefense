# Expansion Notes — Three More Passes

The original build shipped with three passes (Frostgate Pass, The Sundered Reach, The Hollow Crown). This expansion adds
three more passes **one at a time**, each with its own handcrafted route, new original biome palette, map modifier
profile, balance pass, browser QA and its own commit/push.

Working checklist (updated after each map):

| Map | Numeral | Biome | State |
| --- | --- | --- | --- |
| The Drowned Abbey | IV | Drowned — moonlit sea-green | ✅ complete (this stage) |
| Cinderforge | V | Ember — ash, basalt and lava | ⬜ planned |
| The Riven Sky | VI | Astral — indigo, starlight and aether | ⬜ planned |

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

Planned: volcanic foundry route around slag channels and a great forge pit, new `ember` palette (ash snow, basalt,
molten channels, ember aurora), 3,600 px zigzag, more speed and armour pressure, unlock after The Drowned Abbey.

## Map VI — The Riven Sky

Planned: an astral observatory route crossing three star-pools and a central chasm, new `astral` palette (indigo,
silver, magenta/cyan aurora), ~3,888 px route with the fewest buildable refuges of any pass, unlock after Cinderforge.
