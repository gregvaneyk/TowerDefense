# ❄️ Frostfall — The Last Bastion

**A modern, original dark-fantasy tower defense for the browser**, inspired by the beloved custom tower-defense maps
of *Warcraft III: The Frozen Throne* — rebuilt with a cinematic frost-and-ember look, deep buildcraft, boss mechanics,
and quality-of-life that a 2003 custom map could only dream of.

> *The Hollow King has broken the northern seal. The passes between his court and the last hearth-fire must be held.
> Raise your towers. Call the storm. Hold the long night.*

This is an original game: no Warcraft art, audio, names, or trademarks are used. It is not affiliated with or endorsed
by Blizzard Entertainment.

---

## Play now

```bash
npm install
npm run dev
```

Open **http://127.0.0.1:4173**. A desktop/laptop browser (Chrome, Edge, Firefox, Safari) is recommended. The game is
fully client-side — no account, backend, or network calls at runtime.

To build and serve the production bundle:

```bash
npm run build
npm run preview
```

> **Hosting:** the production build is a static SPA (`dist/`, relative asset paths). It can be served from any static
> host, including GitHub Pages, Netlify, Cloudflare Pages, or `npm run preview`.

---

## Screenshot tour

![Frostfall title screen — the moonlit northern citadel, aurora and falling snow](docs/screenshots/01-title.png)

![Campaign pass selection — handcrafted passes, sealed gates and difficulty trials](docs/screenshots/02-campaign.png)

![In-game view — four Rangers on Frostgate Pass, tower forge, wave intel, hero abilities and the Long Night rail](docs/screenshots/03-game-prep.png)

![Wave 20 — the Hollow King, mixed mastered towers, active abilities and boss health bar](docs/screenshots/05-boss-battle.png)

![The Deeper Dark archive page — Drowned Abbey, Cinderforge and The Riven Sky](docs/screenshots/11-campaign-deeper-dark.png)

![The Riven Sky — the astral final pass, starlit pools and a long observatory road](docs/screenshots/12-riven-sky.png)

![Cinderforge — lava channels, basalt islands and forge bridges](docs/screenshots/14-cinderforge.png)

![The Drowned Abbey — flooded cloister causeways](docs/screenshots/13-drowned-abbey.png)

![Victory results — grade seal, statistics, new best and the next pass unsealed](docs/screenshots/08-victory.png)

More screenshots — mastery choice, Field Manual, settings, endless results, unlocked campaign, all six passes — live in
[docs/screenshots](docs/screenshots/). A full QA write-up with measured results and known limitations is in
[docs/QA_REPORT.md](docs/QA_REPORT.md).

---

## The game

- **6 handcrafted maps** — Frostgate Pass, The Sundered Reach, The Hollow Crown, The Drowned Abbey, Cinderforge, and
  The Riven Sky — each with its own landscape, route, difficulty modifiers, bosses and 20-wave campaign. The campaign's\n  pass archive holds two pages of three: **The First Watch** (I–III) and **The Deeper Dark** (IV–VI).
- **6 tower families, 3 tiers each, and 2 mastery specialisations** at tier IV — 30 tower configurations:
  - **Ranger's Roost** → *Moonstalker* (boss-killing crits) or *Windrunner* (three-target volleys)
  - **Ember Mortar** → *Dragonfire* (huge burning blasts) or *Siegebreaker* (boss damage + stuns)
  - **Rimecaller** → *Glacier Spire* (deep slow + freeze) or *Shatter Spire* (bonus damage to chilled foes)
  - **Stormspire** → *Tempest Crown* (long chain lightning + stun) or *Stormbreaker* (anti-boss + ward shredding)
  - **Hexbinder** → *Plaguebringer* (spreading poison) or *Soulreaper* (huge curses + executes)
  - **Runeward** → *Warbanner* (+50% ally damage aura) or *Timeglass* (+35% ally attack speed + slow aura)
- **10 enemy archetypes**, including 4 multi-phase bosses with summons, enrage thresholds, regeneration, healing auras,
  armor, ward, slow resistance and crowd-control resistance.
- **3 active hero abilities** — Frost Nova, Starfall, and Rally the North — with wave-scaled damage and cooldowns.
- **3 difficulties** — Wanderer, Warden, Nightmare — with independent records.
- **Endless mode** after victory, with decaying hope and an ever-scaling night.
- **Readable, modern UX** — range previews, valid/invalid placement ghosts, wave intel, enemy trait chips, targeting
  priorities, effective-stat inspector with buff breakdowns, early-call bonuses, speed controls (1×/2×/3×).
- **Progression & saves** — campaign unlocks, per-map/difficulty best scores, best waves, Endless records, autosaved
  run/resume, and persistent settings in `localStorage`.
- **Fully original procedural audio** — adaptive WebAudio score for menu/campaign/battle/boss/victory/defeat, plus
  throttled SFX generated in code (no audio files to download).
- **Accessibility & comfort** — keyboard shortcuts, visible focus states, reduced-motion and damage-number settings,
  screen-shake toggle, volume controls, mute, labelled icon buttons.

---

## Controls

| Action | Input |
| --- | --- |
| Choose a tower blueprint | `1` – `6`, or click a card in the Forge |
| Place a tower | Left-click open ground beside the road |
| Place several of the same tower | Hold `Shift` while clicking |
| Cancel placement / aiming / selection | Right-click or `Esc` |
| Inspect a tower | Left-click it |
| Upgrade a selected tower | `U`, or the Upgrade button |
| Cycle targeting priority | `F` or the buttons in the inspector |
| Abilities | `Q` Frost Nova · `W` Starfall · `E` Rally the North |
| Aim / cast an ability | Press the key or click the ability icon, then left-click the battlefield |
| Call the next wave (and earn the early-call bonus) | `Space` or `N`, or the button in the Watch Report |
| Pause / resume | `P` (or `Esc` when nothing is selected/aiming) |
| Mute / unmute | `M` |
| Close a dialog | `Esc` |

**Targeting priorities:** *First* (furthest along the path), *Last* (closest to the gate), *Strongest* (highest current
health), *Nearest* (closest to that tower).

---

## How to hold the gate

1. **Build where the road bends.** Towers cover straight stretches and corners. The best spots see the road more than
   once or sit inside a Runeward's aura.
2. **Read the Watch Report.** Each wave previews its enemy composition, dangerous traits and a tip. Bosses are marked.
3. **Call waves early if you are ready.** Every second left on the preparation timer converts into gold. The first
   preparation lasts 30 seconds; later preparations last 12.
4. **Counter the damage type.** Physical arrows are reduced by **Armor**; fire, frost, storm, hex and ability nova are
   reduced by **Ward**. True damage (Starfall, burns and poisons) ignores both. *Cursed* enemies take extra damage from
   everything; *Slowed* enemies are food for a Shatter Spire.
5. **Spend before the seal breaks.** A tier IV mastery usually swings a boss fight more than two scattered tier I
   towers. The last preparation before Wave 20 is the moment to empty your purse.
6. **Save your cooldowns.** Frost Nova and Starfall are for clusters, enrages, and boss arrivals. Rally the North
   multiplies every tower's attack speed at once.
7. **Kill the supports.** Acolytes and the Pale Matriarch heal nearby allies; their auras do not stack, but they will
   absolutely ruin your day.

### The long night

| Act | Waves | What waits in the dark |
| --- | --- | --- |
| I — The First Chill | 1–5 | Thralls, ghouls, healers, bone golems; **The Gravewarden** |
| II — The Long Dark | 6–10 | Veil wraiths, armored columns, swarms; **The Bone Tyrant** |
| III — The Hollow Crown | 11–15 | Dreadknights, plague packs, steel choirs; **The Pale Matriarch** |
| IV — The Last Light | 16–20 | Everything the north remembers; **The Hollow King** |

Clearing Wave 20 wins the campaign. From the victory screen you can continue into **Endless**, where late-wave
patterns return with endlessly scaling health — and no final dawn.

### Maps & difficulty

| Map | Unlock | Character |
| --- | --- | --- |
| I · Frostgate Pass | Available from the start | A long, generous S-curve through pine and frozen stone. Introductory. |
| II · The Sundered Reach | Clear Frostgate Pass on any difficulty | A frozen river splits the field into three crossings. Tactical. |
| III · The Hollow Crown | Clear The Sundered Reach on any difficulty | A short, dark road with few safe places to stand. Relentless. |
| IV · The Drowned Abbey | Clear The Hollow Crown on any difficulty | A flooded cloister with a long winding route and eleven water crossings. Harrowing. |
| V · Cinderforge | Clear The Drowned Abbey on any difficulty | A volcanic foundry of slag channels and lava bridges; faster foes, deep vaults of lives. Merciless. |
| VI · The Riven Sky | Clear Cinderforge on any difficulty | A starlit observatory over three star-pools and a central chasm; the heaviest foes and fewest refuges. Mythic. |

| Difficulty | Enemy health | Speed | Gold | Lives | Score |
| --- | --- | --- | --- | --- | --- |
| Wanderer (Story) | 0.80× | 0.94× | 1.12× | 1.25× | 0.8× |
| Warden (Standard) | 1.00× | 1.00× | 1.00× | 1.00× | 1.0× |
| Nightmare (Hard) | 1.28× | 1.05× | 0.97× | 0.75× | 1.60× |

---

## Tower field guide

| Tower | Role | Damage | Signature |
| --- | --- | --- | --- |
| **Ranger's Roost** | Marksman | Physical | Fast single-target fire; crits from tier II. Masteries: **Moonstalker** (deadeye crits, +25% vs bosses) · **Windrunner** (volleys up to three targets). |
| **Ember Mortar** | Artillery | Magic (fire) | Slow lobbed splash; burn from tier II. Masteries: **Dragonfire** (massive blast + 34/s burn) · **Siegebreaker** (+65% vs bosses, every 3rd shell stuns). |
| **Rimecaller** | Frost mage | Magic | Chills a radius around its target. Masteries: **Glacier Spire** (56% slow, every 4th bolt freezes) · **Shatter Spire** (+65% vs already-slowed enemies). |
| **Stormspire** | Chain mage | Magic | Lightning arcs to extra foes. Masteries: **Tempest Crown** (4 extra arcs, every 5th strike stuns) · **Stormbreaker** (+55% vs bosses, strips 35% ward). |
| **Hexbinder** | Occultist | Magic | Poison DoT + curse that increases all damage taken. Masteries: **Plaguebringer** (poison spreads on death) · **Soulreaper** (+35% curse, executes non-bosses below 12% HP). |
| **Runeward** | Support | — | Aura that buffs towers in range. Auras do not stack — the strongest applies. Masteries: **Warbanner** (+50% damage, +15% range, +10% attack speed) · **Timeglass** (+20% damage, +15% range, +35% attack speed, slows enemies in aura 18%). |

Full stats, costs, descriptions and lore are visible in the in-game Forge and **Field Manual**.

## Enemy field guide

| Enemy | Threat |
| --- | --- |
| Risen Thrall | Basic undead footman. |
| Grave Ghoul | Fast, fragile rusher. |
| Grave Acolyte | Heals nearby non-boss allies for 2.5% max HP/s. |
| Bone Golem | 40% armor; slow and sturdy. |
| Veil Wraith | 35% ward and 60% slow resistance. |
| Dreadknight | Fast mounted revenant with 30% armor and 15% ward. |
| The Gravewarden (W5) | Regenerates 0.3% max HP/s; calls ghouls at 50% health. |
| The Bone Tyrant (W10) | Summons wraiths; enrages at 45% health (+55% speed). |
| The Pale Matriarch (W15) | Heals her brood; summons wraiths at 66% and 33% health. |
| The Hollow King (W20) | Summons his court at 75/50/25% health; enrages at 50% (+45% speed). |

Enemies with **Armor** resist physical damage. Enemies with **Ward** resist magic damage. **Slow resistance** reduces
the effect of slows; **CC resistance** shortens stuns and freezes. Bosses cannot be executed and cannot be healed by
healing auras.

---

## Architecture

```
src/
  game/        Pure, deterministic simulation, data, maps and shared types (no DOM)
    types.ts   Shared contracts
    data.ts    Towers, enemies, waves, abilities, difficulties, helpers
    maps.ts    6 handcrafted 32×18 maps, terrain, rounded path sampling
    engine.ts  stepGame, commands, events, auras, statuses, bosses, progression
  render/      Canvas 2D world renderer: map art, towers, enemies, weather, effects
  ui/          React interface: title/campaign/modals, HUD, sigils, first-watch coach and chronicle
  audio/       Procedural WebAudio music engine + SFX
  state/       localStorage progress/settings/saved-run helpers
  styles/      Design tokens and layout CSS
  App.tsx      Game loop, input, hotkeys, audio/UI orchestration, persistence
```

- **Simulation** is a fixed-step (1/60s) loop applied in up to 12 substeps per animation frame; speed settings simply
  scale the incoming delta. The game state is plain JSON, so it can be saved, resumed and unit-tested headlessly.
- **Rendering** runs independently on `requestAnimationFrame`, reads live state, caches the static map layer, and
  consumes one-shot `GameEvent`s for projectiles, impacts, damage numbers and audio. The HUD updates at ~14 Hz.
- **Audio** is synthesised entirely in the browser; no binary audio assets. First user gesture unlocks the context.
- **Persistence** uses `localStorage` keys: `frostfall.progress.v1`, `frostfall.settings.v1`, `frostfall.run.v1`.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full contracts and [PROGRESS.md](PROGRESS.md) for the build
log and continuity notes. Deeper notes:

- [ENGINE_NOTES.md](docs/ENGINE_NOTES.md) — simulation conventions, rules, test map, balance tuning history.
- [RENDERER_NOTES.md](docs/RENDERER_NOTES.md) — Canvas architecture, event/effect pipeline, performance and art modules.
- [HUD_NOTES.md](docs/HUD_NOTES.md) — in-game components, props, overlay layout, interaction notes.
- [SCREENS_NOTES.md](docs/SCREENS_NOTES.md) — title/campaign/modals contract and 99-check UI audit.
- [AUDIO_NOTES.md](docs/AUDIO_NOTES.md) — original procedural scores, event-to-SFX mapping, measured levels.
- [EXPANSION_NOTES.md](docs/EXPANSION_NOTES.md) — the one-map-at-a-time expansion (Drowned Abbey, Cinderforge, Riven Sky).
- [QA_REPORT.md](docs/QA_REPORT.md) — test evidence, screenshots, bug fixes, limitations and reproduction steps.

---

## Development

```bash
npm install
npm run dev         # Vite dev server at http://127.0.0.1:4173
npm run typecheck   # strict TypeScript, no emit
npm test            # Vitest simulation tests
npm run balance     # headless auto-play balance report
npm run build       # production bundle in dist/
npm run test:e2e    # Playwright browser tests against system Chrome
npm run screenshots # capture docs/screenshots (dev server running)
```

Playwright uses the system Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe` by default; override with
`CHROME_PATH` on other machines.

See [docs/QA_REPORT.md](docs/QA_REPORT.md) for test evidence, screenshots and known issues.

---

## Credits

- **Design, code, art direction, simulation, UI, canvas art, procedural audio**: built for this repository.
- **Inspiration**: the classic *Warcraft III: The Frozen Throne* custom tower-defense maps — mazing/lane defense,
  escalating waves, hero abilities and bosses. Mechanics and tone are an homage; all names, art, writing, code, data,
  and audio are original.
- **Fonts**: Cinzel and Manrope, self-hosted via `@fontsource`.
- **Icons**: Lucide (UI glyphs) plus bespoke SVG sigils drawn for Frostfall.

*Frostfall is an original fan-inspired game and is not affiliated with, endorsed by, or associated with Blizzard
Entertainment, Inc. Warcraft is a trademark of Blizzard Entertainment. No Warcraft assets are included.*
