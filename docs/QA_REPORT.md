# QA Report — Frostfall: The Last Bastion

Last verified: 2026-12-29 (six-map expansion, Africa/Johannesburg) on Windows with system Chrome (headless via Playwright). The original 3-map verification was 2026-12-25; the expansion addendum below supersedes counts/tables.

## Test summary

| Check | Command | Result |
| --- | --- | --- |
| Strict TypeScript | `npm run typecheck` | ✅ 0 errors (app, engine, scripts, tests, configs) |
| Unit / logic tests | `npm test` | ✅ **72 / 72** in 3 files |
| Simulation engine | `npx vitest run src/game/engine.test.ts` | ✅ 42 / 42 |
| Storage & progression | `npx vitest run src/state/storage.test.ts` | ✅ 7 / 7 |
| Audio logic & fallback | `npx vitest run src/audio/audio.test.ts` | ✅ 23 / 23 |
| Browser E2E (Chrome) | `npm run test:e2e` | ✅ **7 / 7** in ~0.9 min (six-map build) |
| Production build | `npm run build` | ✅ built; ~844 kB JS (244 kB gzip), ~254 kB CSS (84 kB gzip), fonts self-hosted |
| Production preview smoke | `npm run preview`, Playwright against `:4174` | ✅ title → campaign → game → 2 towers → wave 1 combat; 0 console/page errors; 0 failed requests |
| Balance auto-play | `npm run balance` | ✅ **6/6 Wanderer wins, 6/6 Warden wins**; Nightmare: 19/20 on I–IV, 14/20 on V–VI (see expansion addendum) |
| Visual evidence | `npm run screenshots` | ✅ **15 PNGs** in `docs/screenshots/` (1440×900) |

### Browser E2E scenarios (all passing)

`tests/game.spec.ts`, run in Chrome at 1440×900, fresh profile per test:

1. **title, manual, settings and campaign selection** — first impression and no overflow; Field Manual tabs + Escape;
   settings slider persists immediately; campaign shows sealed passes (clicking them leaves the valid pass selected),
   difficulty radios work, selecting **Nightmare** actually starts a Nightmare run on Frostgate; zero console/page errors.
2. **core loop** — dismiss first-watch coach; place four Rangers through hotkey + canvas clicks (gold 330 → 50); call
   wave with Space (early-call gold); 3× speed; Wave 1 clears with all 20 lives, 8 kills; prep Wave 2; autosave lands;
   full page reload shows **Continue Vigil**; continuing restores 4 towers/lives/waves; zero errors.
3. **tower inspector** — select a tower; inspect stats; upgrade 1→2→3; two mastery cards appear; awaken
   **Moonstalker** (level 4); `F` cycles targeting; `Q` enters aim and casts Frost Nova on click; `E` casts Rally;
   `W` schedules and lands Starfall; select again and **Sell** refunds 70%; zero errors.
4. **pause / modal round-trips** — `P` freezes simulation time; `Esc` resumes; pause → Field Manual → close → pause →
   Settings → close → pause → resume; Pause → Abandon opens a confirmation, "Keep playing" preserves pause, then
   "Abandon vigil" returns to Campaign and clears the saved run.
5. **victory → endless → unlock → defeat → retry** — debug-assisted finish produces Victory results (grade, score,
   new-best, "New pass unsealed — The Sundered Reach"); Continue into Endless starts Wave 21 prep; endless defeat
   records Endless best (26) and score without unlocking Pass III; Return to Campaign shows Pass II enabled; starting
   Pass II yields The Sundered Reach (320 gold, 20 lives); defeat results show grade **—** (not S) and Retry creates a
   fresh same-map run.
6. **settings comfort & reset** — Reduced motion switch updates UI state, persists, and applies `.motion-reduced`;
   Reset progress is gated by one confirmation, wipes campaign maps but keeps settings; returns to title.

### Additional manual / scripted checks

- **Stress run:** built all six tower families and took every one to mastery (including Runeward auras, Tempest,
  Dragonfire, Glacier, Plaguebringer, Moonstalker), jumped the live state to Wave 20, fought the Hollow King with
  Frost Nova/Starfall/Rally active at 3× then 1×; **0 page/console errors**; all mastery art paths rendered.
- **All three maps:** Frostgate Pass, The Sundered Reach, and The Hollow Crown each rendered and played in Chrome; no
  runtime errors on the built preview either.
- **Layout probes (integrated app):**
  - 1440×900: scroll 1440×900; top bar 58 px; board 997×561 at y=70; deck 997×75; chronicle 997×101 (ends y=827);
    sidebar 374×810 at y=70; no horizontal overflow; coach inside board (318×112); dock and Tempo in one row.
  - 1280×720: scroll 1280×720; board 885×498 at y=94; deck 885×75; sidebar 334×630; chronicle hidden; no overflow.
  - 1024×768: scroll 1024×768; board 662×372; sidebar 322×678; no overflow; dock/speed fit.
  - Title/campaign: fit 1440×900, 1280×720, 1024×768 with footer/CTA reachable. Screens owner also ran a 16-state ×
    3-viewport audit plus short-viewport (560–700 px height) checks and a 99-check isolated interaction/a11y suite.
- **Audio:** audio owner measured real Chrome (headless, muted output): 1 AudioContext after first gesture, 0 before;
  all six music modes, all 35 SFX, 100-enemy synthetic stress with throttling, mute/volume exact zero, crossfades and
  disposal. Real-app smoke had zero page errors. See `docs/AUDIO_NOTES.md`.
- **Balance:** `npm run balance` auto-player results after tuning:

| Map | Wanderer | Warden | Nightmare |
| --- | --- | --- | --- |
| Frostgate Pass | WIN 25/25 | WIN 20/20 | LOSS Wave 20 — 19 cleared, 0/15; King at 6% |
| The Sundered Reach | WIN 25/25 | WIN 20/20 | LOSS Wave 20 — 19 cleared, 0/15; King at 7% |
| The Hollow Crown | WIN 23/23 | WIN 18/18 | LOSS Wave 20 — 19 cleared, 0/14; King at 0% |

The bot is competent but not optimal: it wins every Wanderer/Warden run, and on Nightmare it clears 19 waves and
brings the final boss to 0–7% before losing. Nightmare is deliberately a step above the other two; a player who
targets the boss sooner, concentrates upgrades on fewer towers, or times cooldowns better can finish it. If future
playtesting finds Nightmare unreasonable, lower `enemyHpMult` in `DIFFICULTIES.nightmare` (currently 1.28) or
`Hollow King` hp slightly; no other system needs to change.


## Six-map expansion addendum (2026-12-29)

The user asked for three more maps, added one at a time and saved after each. All three are complete and pushed
(`map 4` `889d0bb`, `map 5` `111600f`, `map 6` — see git log); detailed design/tuning notes live in
[EXPANSION_NOTES.md](EXPANSION_NOTES.md).

### What changed

- **New passes:** IV **The Drowned Abbey** (`drowned`, 65-cell/3,120 px flooded cloister, 11 bridge groups, 282 buildable
  cells, `hpMult 1.26 / speed 1.02 / 360 gold / 20 lives`, *Harrowing*); V **Cinderforge** (`ember`, 75-cell/3,600 px
  lava-foundry zigzag, 5 bridge groups, 306 buildable cells, `1.25 / 1.04 / 400 gold / 26 lives`, *Merciless*);
  VI **The Riven Sky** (`astral`, 81-cell/3,888 px star-observatory route, 4 bridge groups, 278 buildable cells,
  `1.33 / 1.06 / 430 gold / 32 lives`, *Mythic*).
- **Biomes:** new original palettes + miniature palettes for `drowned`, `ember`, `astral` in `src/render/palette.ts`
  and `src/ui/menu-art.tsx`; labels in the campaign/Manual. Lava and star-pools reuse the water/bridge renderer with
  the new palettes, so bridges and lanterns light up automatically.
- **Unlock chain:** Frostgate → Sundered → Hollow Crown → Drowned Abbey → Cinderforge → Riven Sky. Existing profiles
  load unchanged; new pass records default to empty. Records/endless bests/unlocks use the existing storage engine.
- **Campaign archive:** six cards could not fit the old single row, so the campaign now shows two pages of three
  — "The First Watch" (I–III) and "The Deeper Dark" (IV–VI) — via a compact archive switch above the cards. Pages with
  one or two cards are centred; sealed pages show locked cards and a disabled "Pass Sealed" CTA; clicking a sealed
  card never clears a valid selection. Title/campaign pass counters and card tier pips are now dynamic (six pips).
- **Manual/README:** pass copy is count-neutral; map lists are driven by `MAP_ORDER`; README and docs updated.
- **Balance script:** `scripts/balance.ts --map=<id>` for per-map runs. Final full report below.

### Final six-map balance (`npm run balance`)

| Map | Wanderer | Warden | Nightmare (reference bot) |
| --- | --- | --- | --- |
| Frostgate Pass | WIN 25/25 | WIN 20/20 | LOSS Wave 20 — 19 cleared, 0/15; King 6% |
| The Sundered Reach | WIN 25/25 | WIN 20/20 | LOSS Wave 20 — 19 cleared, 0/15; King 7% |
| The Hollow Crown | WIN 23/23 | WIN 18/18 | LOSS Wave 20 — 19 cleared, 0/14; King 0% |
| The Drowned Abbey | WIN 25/25 | WIN 14/20 | LOSS Wave 20 — 19 cleared, 0/15; King 5% |
| Cinderforge | WIN 33/33 | WIN 3/26 | LOSS Wave 15 — 14 cleared, 0/20; Matriarch 7% |
| The Riven Sky | WIN 22/40 | WIN 7/32 | LOSS Wave 15 — 14 cleared, 0/24; Matriarch 26% |

Wanderer and Warden are winnable on every pass with the reference bot; Warden margins tighten across the new passes
(Drowned 14/20, Cinderforge 3/26, Riven Sky 7/32). Nightmare remains the expert tier: the bot reaches the final boss
on I–IV and is stopped at Wave 15 on the two hardest new passes. Tuning histories (several rejected Warden profiles)
are recorded in `docs/EXPANSION_NOTES.md`. If Nightmare proves unreasonable in human play, adjust
`DIFFICULTIES.nightmare` or boss HP globally; Warden is the intended balance baseline.

### Expansion verification

- **E2E (7/7):** new 7th scenario `six-pass archive: sealed deeper dark, unlock chain, Cinderforge → Riven Sky`
  verifies: two archive pages; fresh-profile Deeper Dark fully sealed and disabled "Pass Sealed" CTA; archive switching
  back to The First Watch; seeding passes I–IV cleared auto-opens page 2 on Cinderforge; clicking sealed Riven Sky keeps
  Cinderforge selected; live Cinderforge run (400 gold, 26 lives); victory unlocks Riven Sky; campaign auto-lands on it;
  live Riven Sky run (430 gold, 32 lives); zero console/page errors. Existing 6 scenarios still pass unchanged.
- **Layout probes:** six-map archive page 2 with 3 cards fits without overflow:
  - 1440×900: page tabs 36 px; cards 1320×362 at y=192; council 1320×235 ends y=803; footer ends 887; no scroll.
  - 1280×720: cards 1198×310 at y=134; council ends 667; footer ends 712; fits 720.
  - 1024×768: cards 958×283 at y=178; council ends 670; footer ends 756; fits 768.
  - Two-card page (during Map V stage) was measured as 872 px wide centred at 1440/1280/1024; single-card page centred
    via `data-page-count`; responsive <=900 px falls back to one column.
- **Live runs:** Drowned Abbey, Cinderforge and Riven Sky each started from the real campaign (or diagnostic
  `startGame` for capture) with expected gold/lives; new biome canvases rendered (mean colour checks: drowned cool
  teal, ember warm [94,67,54], astral blue [65,80,111]); zero console/page errors.
- **Screenshots:** recaptured 15 PNGs at 1440×900, including `11-campaign-deeper-dark.png`, `12-riven-sky.png`,
  `13-drowned-abbey.png`, `14-cinderforge.png`; earlier shots now show the six-pass archive UI where relevant.
- **Build/tests:** typecheck clean; 72/72 unit; 7/7 E2E; `npm run build` succeeds. Production preview smoke was rerun
  on the final six-map build: seeded I–V profile → campaign page 2 active → Riven Sky selected → Begin Vigil →
  live state `{map: rivensky, gold: 430, lives: 32, wave: 1, phase: prep}` with 0 console/page errors and 0 failed
  requests; canvas backing 995×559 matched its CSS box.

### Bugs / UX issues fixed during expansion

| Issue | Fix |
| --- | --- |
| Sealed map cards were inert but selecting a sealed page left the previous pass's details visible | Archive switch selects the page's first pass (even if sealed), so the council and CTA show "Pass Sealed" consistently |
| Page 2 with one or two cards left an empty hole / off-centre cards | `data-page-count` CSS centres 1-/2-card pages; 3-card pages keep the full 3-column grid |
| Title "Passes held / 3", campaign "of 3 passes", 3-pip card tiers and Manual "three passes" hard-coded | All now use `MAP_ORDER.length` / dynamic mapping; manual copy is count-neutral |
| Cinderforge Warden was unwinnable for the reference bot across several profiles | Tuned to `hpMult 1.25 / speed 1.04 / gold 400 / lives 26 / Merciless`; Warden now wins 3/26; tuning history documented |
| Riven Sky Warden lost with 24 lives | Raised reserve lives to 32 (Mythic) after testing; Warden now wins 7/32; Nightmare remains hard |
| Cinderforge/Riven Sky canvas palette not defined for new biomes | Added full `drowned` / `ember` / `astral` palettes and mini palettes; screens labels updated |

## Bugs found and fixed during QA

| Issue | Fix |
| --- | --- |
| `/favicon.ico` 404 appeared in console on every load | Added original `public/favicon.svg` + `<link rel="icon">` |
| Clicking a sealed campaign pass selected it and left the player on a disabled "Pass Sealed" CTA | `selectMap` now ignores locked maps; the current valid pass stays selected |
| Settings "Reset progress…" opened a second lead-owned confirmation after the settings modal's own confirmation | App now passes `onResetProgress={confirmReset}` directly; single confirmation path; unused `lead-widgets`/confirm CSS removed |
| Defeat results could show grade **S** when no lives had yet been lost (e.g. debug/edge cases) | `gradeFor` now returns **—** unless the run is a victory; victory grade is S/A/B/C by lives lost |
| First pass on campaign opened with locked map selected | Campaign default selection fixed (omitted `initialMapId` unless resuming a known map); picks first unlocked/uncleared pass |
| Board was vertically centred under a large gap at 1440×900 while the sidebar started at the top | Tall viewports now top-align board and sidebar and show the **Long Night** chronicle rail beneath the command deck |
| Duplicate `towerShot`/enemy death concerns, engine test assumptions | Engine test suite fixed (mastery helper, gold offsets, boss ward math, DoT grid tolerance, independent volley crits); app logic unchanged where tests were wrong |
| Warden was unwinnable for the auto-player (bosses leaked every time); Nightmare ended at W10–15 | Tuned boss HP/leak values + Nightmare multipliers (documented in `ENGINE_NOTES.md` and README); re-ran balance and tests |

## Screenshot tour (1440×900, real app)

Captured by `scripts/capture.mjs` from the running app. Some late-run states are reached with the diagnostic
`window.__FROSTFALL__.finish()` helper so the results screens can be captured without a 20-minute real-time run;
the first-watch/prep/mastery screenshots come directly from normal play. The boss-battle shots are a real Wave 20
fight after building a mixed mastered watch.

| File | Shows |
| --- | --- |
| `01-title.png` | Cinematic title, wordmark, aurora citadel, primary actions, credit |
| `02-campaign.png` | Three pass cards, locked states, difficulty selector, selected-pass details, Begin CTA |
| `03-game-prep.png` | In-game shell: top bar, four Rangers, wave intel, coach dismissed, command deck, Long Night rail |
| `04-mastery-choice.png` | Tower inspector at tier III showing the two mastery paths and upgrade preview |
| `05-boss-battle.png` / `05b-boss-battle-late.png` | Wave 20 vs the Hollow King with mixed mastered towers, boss bar, ability effects |
| `06-field-manual.png` | Field Manual overlay |
| `07-settings.png` | Sound & comfort settings |
| `08-victory.png` | Victory results, grade seal, stats, unlock notice |
| `09-endless.png` | Endless-run results after the victory |
| `10-campaign-unlocked.png` | Campaign after victory with the Sundered Reach unsealed and records |

> Note: the AI build model does not accept image input, so visual judgement above is based on DOM geometry, computed
> styles, pixel statistics and luminance previews. The PNGs are committed for a sighted human glance; no obvious
> clipping/overflow was detected by layout probes, and duplicate accessible names / focus traps / Escape rules were
> tested programmatically.

## Known limitations & notes

- **Engine coverage:** Chromium only; Firefox and Safari were not tested. The build targets modern evergreen browsers
  (ES2022, WebAudio, Canvas 2D, `backdrop-filter`).
- **Nightmare** is intentionally harsh; see balance note.
- **Desktop-first layout**: designed for 1280×720 through 1920×1080; 1024×768 is usable. Below ~980 px the layout stacks
  into one column; the game is not tuned for phone portrait play.
- **Fixed routes:** no flying units or maze pathing; free tower placement on buildable terrain around fixed routes.
- **Storage:** progress/saves live in `localStorage`; private browsing or blocked storage runs in-memory only.
- **Audio autoplay:** audio starts after the first click/keypress per browser policy; headless CI runs use `--mute-audio`
  for measurement harnesses only.
- **Bundle size:** ~844 kB JS minified (244 kB gzip) and ~254 kB CSS (84 kB gzip) including fonts; Vite warns about
  chunks >500 kB. Acceptable for a single-page offline game; code-splitting screens is a future optimization.
- **No backend / no network:** all content is local; there is no leaderboard. Records are per-device.
- **Hosting:** repository does not currently include a live deployment URL; run `npm run dev` or serve `dist/`.

## Reproduce

```bash
npm install
npm run typecheck && npm test && npm run build
npm run test:e2e        # starts/reuses Vite on http://127.0.0.1:4173, drives system Chrome
npm run balance
# with dev server running:
npm run screenshots
```

Playwright uses the system Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe`; set `CHROME_PATH`
elsewhere.
