# Frostfall — Audio Notes

> Original procedural music and sound effects for **Frostfall: The Last Bastion**.
> Built with WebAudio only — no audio files, no samples, no third-party libraries, no copyrighted melodies.
> Owner: audio agent · Stage 5 (task-5) · Files: `src/audio/**`, `docs/AUDIO_NOTES.md`

---

## 1. What this is

A complete, self-contained audio layer for the game:

- **Six original music modes** — `menu`, `campaign`, `battle`, `boss`, `victory`, `defeat` — each a hand-composed,
  loopable, bar-scheduled score in a shared "cold northern dark-fantasy" sound world. Tempos run from 52 BPM
  (defeat lament) to 126 BPM (boss), with a D-minor → D-major arc for victory.
- **35 canonical sound effects** covering UI, economy, every tower family, enemy deaths, leaks, bosses, all three
  abilities, wave cues and stingers, each synthesised from oscillators, noise and generated impulse responses.
- **Automatic GameEvent → SFX mapping** with per-sound minimum gaps, a global combat budget, a concurrency cap,
  per-enemy pitch colour and small pitch/level humanisation — designed to stay comfortable during a 100-enemy wave.
- **No autoplay violations**: no `AudioContext` exists until a user gesture calls `unlock()`. Before unlock, music
  requests are remembered and SFX calls are silent no-ops. Without WebAudio (Node/SSR/old browser) everything is a
  graceful no-op.
- **Volume / mute control**, **crossfades**, **click-free loops**, a **master compressor + soft-clip limiter**, and an
  analyser-based diagnostics API used for the QA measurements in §11.

Everything is imported through one module:

```ts
import { audio } from './audio';
```

---

## 2. Quick integration

The current `App.tsx` wiring already matches the API. Minimal recipe:

```ts
import { useEffect } from 'react';
import { audio } from './audio';

// 1) First user gesture → create/resume the AudioContext.
//    (App does this with one-shot window listeners; the audio module also
//    listens for pointerdown/keydown itself, so the very first click sounds.)
useEffect(() => {
  const unlock = () => void audio.unlock();
  window.addEventListener('pointerdown', unlock, { capture: true, once: true });
  window.addEventListener('keydown', unlock, { capture: true, once: true });
  return () => {
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };
}, []);

// 2) Reflect settings (sliders are 0..100 → divide by 100).
useEffect(() => {
  audio.setMusicVolume(settings.musicVolume / 100); // default 62 → 0.62
  audio.setSfxVolume(settings.sfxVolume / 100);     // default 72 → 0.72
  audio.setMuted(settings.muted);                   // default false
}, [settings.musicVolume, settings.sfxVolume, settings.muted]);

// 3) Drive music from app phase / screen.
useEffect(() => {
  audio.playMusic(desiredMusic); // 'menu' | 'campaign' | 'battle' | 'boss' | 'victory' | 'defeat'
}, [desiredMusic]);

// 4) Every frame after engine.drainEvents(state):
audio.handleGameEvents(events);
```

Notes for the integrator:

- **Music mode selection stays in the app.** `handleGameEvents` only plays SFX; it never changes the music mode.
  The existing `musicModeFor(screen, state)` (title → menu, campaign → campaign, victory/defeat phases, any live
  boss → boss, otherwise battle) is exactly the intended behaviour. Boss music starts when the boss spawns and
  crossfades back to battle when the boss dies.
- **UI sounds need no extra wiring.** The module auto-attaches global capture listeners (see §6) that unlock on the
  first pointer/key gesture, play `uiClick` on interactive elements, `uiHover` on hover, `uiToggle` for
  checkboxes/radios, and support `data-sfx="…"` overrides. You can still call `audio.playSfx(...)` directly for
  bespoke moments; the shared throttle prevents double-firing.
- **Do not construct another engine.** Use the exported `audio` singleton (`createAudioEngine()` exists only for
  tests). If you hot-reload, Vite disposes the old singleton and its listeners automatically.
- **`dispose()` is revivable, not permanent.** It stops sound, closes the context and clears timers, but keeps
  volume/mute preferences and the last requested music mode. A later `unlock()` (or `playMusic` + gesture) brings
  audio back. Calling it in a React StrictMode effect cleanup therefore does not brick audio; if you do call it on
  unmount, call `playMusic(desiredMusic)` again on remount, or simply don't dispose — the app shell should only
  dispose on a real teardown.

---

## 3. Public API

Export from `src/audio/index.ts` (the interface is `AudioEngine` in `src/audio/types.ts`):

```ts
export const audio: AudioEngine;
```

| Method | Signature | Behaviour |
| --- | --- | --- |
| `unlock` | `unlock(): Promise<void>` | Create the AudioContext (if needed) and `resume()` it. Idempotent, never throws, safe to call from any gesture. If `playMusic` was requested earlier, the pending mode starts once the context is running. |
| `playMusic` | `playMusic(mode: MusicMode): void` | Crossfade to a score (see §4). Repeating the sounding mode is a no-op. Before unlock (or before the context is running) the request is remembered. Invalid values are ignored. |
| `stopMusic` | `stopMusic(): void` | Fade out and stop the current score (≤ 1 s), cancel any pending pre-unlock request. |
| `setMusicVolume` | `setMusicVolume(volume: number): void` | 0..1, clamped; non-finite input ignored. Linear gain with a 50 ms smoothing constant. Applied to the music bus (dry **and** reverb). |
| `setSfxVolume` | `setSfxVolume(volume: number): void` | 0..1, clamped; identical semantics on the SFX bus (dry **and** reverb). |
| `setMuted` | `setMuted(muted: boolean): void` | Mutes/unmutes the master bus (25 ms smoothing). Music keeps its place while muted; no scheduling stops. |
| `handleGameEvents` | `handleGameEvents(events: GameEvent[]): void` | Map a drained event batch to throttled, varied SFX (§7, §8). Safe every frame, empty/malformed batches, and before unlock. |
| `playSfx` | `playSfx(name: SfxName): void` | Play one UI/one-shot sound by canonical name or alias (§5). Goes through the same throttle/concurrency guard. Silent no-op before unlock or for unknown names. |
| `dispose` | `dispose(): void` | Stop all sessions/timers, close the AudioContext, drop the graph. Safe to call repeatedly; see the revivable note in §2. |
| `isUnlocked` *(extra)* | `isUnlocked(): boolean` | True when a context exists and is `running`. |
| `getMusicMode` *(extra)* | `getMusicMode(): MusicMode \| null` | Mode currently sounding (not a retired/fading session). |
| `getOutputLevel` *(extra)* | `getOutputLevel(): { peak: number; rms: number }` | Peak/RMS (0..1) of the final master output from the 2048-sample analyser. Used for QA and optional visualisers. |
| `getDiagnostics` *(extra)* | `getDiagnostics(): AudioDiagnostics` | `{ contextState, unlocked, musicMode, desiredMusicMode, musicVolume, sfxVolume, muted, activeSfxVoices, sfxPlayed, sfxThrottled, sfxDropped }`. |

Types and constants exported from `src/audio/index.ts`:

- Types: `AudioEngine`, `MusicMode`, `SfxName`, `CanonicalSfxName`, `SfxAlias`, `SfxCue`, `SfxPriority`, `AudioDiagnostics`, `OutputLevel`, `MusicScoreMeta`, `ThrottleOptions`, `ThrottleResult`, `UiFeedbackHandle`, `UiFeedbackOptions`.
- Values: `MUSIC_MODES`, `MUSIC_MODE_INFO`, `MUSIC_SCORE_META`, `SFX_NAMES`, `SFX_ALIASES`, `resolveSfxName`, `AUDIO_DEFAULTS`, `SFX_PRIORITY`, `SFX_MIN_GAP_MS`, `COMBAT_BUDGET`, `MAX_CONCURRENT_SFX`, `MORTAR_FLIGHT_MS`, `FROST_CHILL_DELAY_MS`, `HEX_POISON_DELAY_MS`, `COIN_DELAY_MS`, `SELL_COIN_DELAY_MS`, `SfxThrottle`, `mapGameEvent`, `sfxPriority`, `attachUiFeedback`, `AudioEngineImpl`, `createAudioEngine`.

---

## 4. Music

### 4.1 Modes

All six scores are original compositions written for Frostfall. Each loops seamlessly on a continuous bar grid; the
shared "Last Light" motif ties them together.

| Mode | Title | BPM | Bars / loop | Loop length | Key & mood |
| --- | --- | --- | --- | --- | --- |
| `menu` | *The Long Watch* | 54 | 8 (4/4) | ≈ 35.6 s | D minor. Haunting dark string pad + open-fifth drone, glass-bell lament **D–A–F–E / D–C–A / B♭–D–F–E / D–C–B♭ / G–B♭–D–C / B♭–A–G / A–D–E–D / C♯–E–A**, sparse lyre plucks, distant "ooh" choir on B♭ and the A7sus4→A7 turn, soft ritual deep drum, cold wind bed. |
| `campaign` | *Choose Your Vigil* | 72 | 8 (4/4) | ≈ 26.7 s | D minor, warmer F/C lifts: Dm–B♭maj7–F(add9)–C(add9) | Dm–B♭maj7–Gm(add9)–A7sus4→A7. Moving lyre arpeggios in eighths, soft frame-drum pulse, icy bell sparkles, choir swells, distant horn call over the second half. Anticipatory, mysterious, "the vigil begins". |
| `battle` | *The Watch Holds* | 100 | 16 (4/4) | ≈ 38.4 s | D minor. Dm–Dm–B♭–C–Dm–Dm–Gm–A7sus4→A7, then B♭–C–Dm–Dm–Gm–B♭–A7sus4–A7. Low war drums + frame drums, syncopated bass pulse, restrained spiccato cello ostinato, quiet choir, sparse ice bells; second half adds the horn theme (F–E–D–F | G–E–D | A–G–F–E | D | G–B♭–A–G | F–D–F | E–D–E | C♯–E–A). Tension with forward motion. |
| `boss` | *The Hollow Crown* | 126 | 16 (4/4) | ≈ 30.5 s | D minor with Phrygian/tritone colour (E♭, A♭). Dm–Dm–E♭–Dm–Dm–B♭–E♭–A7sus4→A7 / Dm–Dm–E♭–Dm–B♭–A♭maj7–A7sus4→A7. Heavier war drums with 16th-note fills, low brass swells on every bar (Dm adds A♭), dissonant choir clusters (D4–E♭4–A4 etc.), fast 16th spiccato ostinato, driving eighth bass pedal, menacing low horn motif in bars 4–8 & 12–16, tritone bell pings, risers and crashes. |
| `victory` | *Dawn Over the Bastion* | 76 | 8 (4/4) | ≈ 25.3 s | D major (Picardy resolution): Dadd9–Gadd9–Bm7–A–Dadd9–G–Em7–A7sus4→A. Warm pad, harp arpeggios, horn theme **F♯–A–D–A | B–A–G–D | F♯–E–D–F♯ | E–C♯–E | F♯–A–D–E–D | B–A–G–B | D–B–G–E | E–D–C♯–E**, glass bells, warm "ah" choir from bar 5, soft timpani/frame roll into the loop. |
| `defeat` | *The Light Fails* | 52 | 8 (4/4) | ≈ 36.9 s | D minor. Dm–C(add9)–B♭maj7–A7sus4→A7–Gm–Dm/F–Em7♭5–A7sus4→A7. Cold dark drone + fading pad, slow descending bowed-string lament **A–G–F | E–D–C | D–C–B♭ | A–G–E | D–C–B♭–A | A–G–F | G–F–E | E–D–C♯–A**, somber "ooh" choir, sparse lyre, icy bell tolls and a hollow low gong, soft funeral deep drum every two bars, wind. |

`MUSIC_SCORE_META` exposes `{ bpm, beatsPerBar, barsPerLoop, loopSeconds }` if a debug overlay wants it.

### 4.2 How the scheduler works

- `MusicSession` (`src/audio/music.ts`) owns a session output gain, a reverb-send gain, a wind bed, a seeded PRNG
  (`mulberry32`) and a look-ahead bar scheduler.
- Every 80 ms the scheduler places all bars that begin within `LOOKAHEAD_SECONDS = 1.15 s` of
  `AudioContext.currentTime`. Notes are scheduled at absolute audio times (no `setTimeout` jitter for musical
  events), so timing stays tight. If the tab was hidden and timers were throttled, the bar grid jumps forward instead
  of dumping stale bars into the present.
- A mode is a function `scheduleBar({ bar, t, beat, barDur, rng, bus })` that composes one bar using shared
  instruments (`playPad`, `playChoir`, `playBell`, `playPluck`, `playSpiccato`, `playBrassSwell`, `playLead`,
  `playBass`, `playDrum`, `playNoise`, `startWind` in `src/audio/synth.ts`). `bar` is monotonic; each mode uses
  `bar % barsPerLoop` for its progressions and phrases.
- **Seamless loops:** all envelopes have real attack/release ramps (no hard gains at t=0 or loop boundaries); the
  bar grid is continuous time; the last bar resolves into the first (A7 → Dm / A → D / A7 → Dm); long release tails
  and reverb overlap the seam. The wind bed uses a crossfaded stereo noise buffer, so its own loop seam is smooth.
- **Crossfades:** each session has independent dry (`out`) and reverb-send (`rev`) gains, automated in lockstep.
  `playMusic(next)` fades the old session out over its mode-specific fade (`crossfadeOutSeconds`), starts the new
  session immediately with its own fade-in, and disposes the old session after the fade. Routed through the music
  bus, so the crossfade follows the user's music volume and mute too.
- **Fade defaults:** menu in 1.8 s / out 2.2 s; campaign 1.4 / 1.9; battle 0.8 / 1.5; boss 0.7 / 1.4; victory 0.7 /
  2.0; defeat 1.1 / 2.4. When replacing an old mode, the engine uses shorter context-aware fades: battle→boss 1.4 s,
  boss→battle 1.5 s, menu↔campaign 1.7–2.0 s, →victory/defeat ≈ 1.15 s (outgoing) with the new mode fading in over
  its own 0.7–1.1 s; leaving victory/defeat 0.9 s.
- **Per-mode output trim** (`MusicDef.gain`: menu 0.72, campaign 1.75, battle 1.85, boss 1.5, victory 1.12,
  defeat 0.95) balances the six scores at a comparable perceived level before the music bus. See §11 for measured
  levels.
- **Instrument voices** are created per note and stop themselves; no permanent per-note nodes accumulate. A session
  disconnecting after fade leaves no scheduling or wind sources behind.

### 4.3 Originality

Every melody, bass line, ostinato, chord progression, drum pattern and sound recipe in this module was written for
Frostfall. Nothing is transcribed from Warcraft, film, folk or game soundtracks. The "Last Light" motif
(D–A–F–E–D and its family) is original to this game and appears in the menu bells, the battle horn theme, the
victory horn and the defeat lament to give the six cues a shared musical identity.

---

## 5. Sound effects

### 5.1 Canonical names (`SFX_NAMES`, type `SfxName`)

`SfxName` accepts the canonical names below **and** friendly aliases (`SFX_ALIASES`). Use `resolveSfxName(name)` if
you need the canonical form. Aliases: `click`, `hover`, `confirm`, `back`, `error`, `toggle`, `placement`, `place`,
`upgrade`, `sell`, `gold`, `arrow`, `crit`, `mortar`, `explosion`, `frost`, `chill`, `lightning`, `hex`, `poison`,
`death`, `heavyDeath`, `leak`, `life`, `wave`, `horn`, `roar`, `enrage`, `summon`, `nova`, `starfall`,
`starfallCast`, `starfallImpact`, `rally`, `victory`, `defeat`. (Example: `playSfx('placement')` → `towerPlace`.)
`data-sfx="back"` on a button also works. Unknown names are ignored safely at runtime.

| Group | Canonical names | Character |
| --- | --- | --- |
| UI | `uiClick`, `uiHover`, `uiConfirm`, `uiBack`, `uiError`, `uiToggle` | Tiny glass tap; airy hover tick (very quiet); rising A5→D6 bell for confirm; falling E5→A4 for back; soft muted double-thunk for errors; toggle blip. |
| Build & economy | `towerPlace`, `towerUpgrade`, `towerSell`, `coin` | Stone/wood placement thud with a lyre+bell confirm; rising D–F–A–D–F–A bell/pluck arpeggio + shimmer for upgrade; downward tone + coin jingle for sell; short two-note coin ping. |
| Ranger | `arrowShot`, `arrowCrit` | Bow twang + short filtered whoosh; crit adds a bright E6 glass ping. |
| Mortar | `mortarLaunch`, `mortarExplosion` | Low "thoomp" + short rising hiss; delayed heavy lowpass boom, sub drop, rumble and crackle. |
| Frost | `frostCast`, `frostChill` | Icy noise shimmer + D6/A5 bells + sub tap; soft spreading cold-air layer with sparse glass pings. |
| Storm | `lightningChain` | Three descending crack+zap hops (Gaussian noise bursts + fast saw fall) over a low thump; louder for more chain hops. |
| Hex | `hexCast`, `hexPoison` | Detuned minor-second triangle drone + dark noise whoosh + hollow G4 bell; bubbling hiss with low blips. |
| Enemies | `enemyDeath`, `enemyDeathHeavy`, `enemyLeak`, `lifeLost`, `bossDeath` | Short body thump + dust; heavy low thump + rumble; gate crack + sub drop + low bell; slow low A3→F3 bells for a life lost; multi-layer boss death (sub drop, rumble, shatter, low gong, descending moan cluster, rising ice-bell release, ~3.6 s). |
| Waves & bosses | `waveHorn`, `waveClear`, `bossRoar`, `bossEnrage`, `bossSummon` | Wide low horn call D3→A3 with octave support, bell and air swell (~2.3 s); rising D-major bell arpeggio + soft horn + shimmer; guttural detuned saw growl + sub + breath noise; rising snarl with sub impact; eerie rising whoosh + D/E♭ minor-second bell cluster + low thump. |
| Abilities | `abilityNova`, `abilityStarfallCast`, `abilityStarfallImpact`, `abilityRally` | Ice burst (noise sweep, sub drop, D6/A5/E6 bells, high shimmer); ~0.9 s celestial charge with rising tone + bells; large true-damage impact (sub drop, noise burst, shatter, D6/A6 bells, low horn, shimmer); heroic D4–A4–D5 horn fanfare with warm pad, bells, frame drums and kick. |
| Stingers | `victoryStinger`, `defeatStinger` | Bright D-major bell arpeggio + horn flourish + warm pad + timpani/crash + shimmer (~3.3 s); low D gong + A3→F3→D3 horn descent + sub swell and wind (~3.8 s). |

Every recipe is in `src/audio/sfx.ts` (`playSfxVoice`), with a `SFX_LEVEL_TRIM` table applied on top so quiet
chimes sit next to louder impacts. `playSfxVoice` returns its approximate duration (used to track concurrent voices).

### 5.2 `data-sfx` overrides and auto UI feedback

`attachUiFeedback(audio)` is installed by `src/audio/index.ts` (and re-exported for manual use). It does:

- `pointerdown` / `keydown` anywhere → `audio.unlock()` (in addition to App's own listeners).
- `pointerdown` on `button, [role="button"], a[href], summary, [data-sfx]` → `uiClick` (checkboxes/radios →
  `uiToggle`; disabled / `aria-disabled="true"` / `data-sfx-mute` elements are skipped).
- `pointerover` on the click set plus checkboxes/radios/selects → very quiet `uiHover` (not for touch, not while a
  button is held, not repeated for the same element).
- `Enter` / `Space` on a focused control → `uiClick` (links are left to the browser's own activation).
- `data-sfx="uiConfirm"` (or `back`, `error`, any canonical name/alias, e.g. `data-sfx="uiBack"`) overrides the
  sound for that element. Good candidates: `data-sfx="uiConfirm"` on Begin Vigil / Resume / Continue, `data-sfx="uiBack"`
  on Back / Close / Abandon, `data-sfx="towerSell"` if a "sell" shortcut should sound different. Absent attributes
  fall back to `uiClick`.
- Because all playback shares the engine throttle, an app that also calls `playSfx('uiClick')` in `onClick` won't
  double-fire (first one wins within the 45 ms gap).

To disable or customise auto feedback, edit the single `attachUiFeedback(audio)` call in `src/audio/index.ts` (for
example `attachUiFeedback(audio, { hovers: false })`) — the index keeps that handle private for HMR disposal. If you
call `attachUiFeedback(audio, …)` yourself as well, keep the returned `{ detach() }` handle and call it on unmount;
extra attachment is safe (the shared throttle absorbs duplicate clicks) but two sets of listeners are wasteful.

---

## 6. GameEvent → SFX mapping (`mapGameEvent`)

Mapping is a pure function in `src/audio/events.ts`, covered by unit tests. Delayed cues are scheduled by the engine
with tracked timers and go through the same throttle when they fire.

| GameEvent | SFX cue(s) | Notes |
| --- | --- | --- |
| `waveStart` | `waveHorn` | One horn call per wave (critical priority). |
| `waveClear` | `waveClear`, then `coin` at +140 ms (gain 0.55) | Rising bell arpeggio; coin is a soft sparkle. |
| `victory` | `victoryStinger` | App also calls `playMusic('victory')`. |
| `defeat` | `defeatStinger` | App also calls `playMusic('defeat')`. |
| `enemySpawn` (boss) | `bossRoar` | Non-boss spawns are intentionally silent (visual only). |
| `enemySpawn` (non-boss) | — | Spawn spam is visual only. |
| `enemyDamaged` | — | Deliberately silent (hit/DoT/ability ticks would flood; damage feedback is visual). |
| `enemyDied` (non-boss) | `enemyDeath` (thrall, ghoul ×1.12, acolyte ×1.06, wraith ×1.24) or `enemyDeathHeavy` (golem ×0.86, dreadknight ×0.94) | Per-enemy pitch colour, slightly softer for small units. Unknown/boss-class types → heavy thud. |
| `enemyDied` (`isBoss`) | `bossDeath` | Includes all four bosses; never also a regular death cue. |
| `enemyLeaked` | `enemyLeak` | Gain scales gently with `leak` (0.82 → 1.3). `lifeLost` is available for manual use (e.g. UI warning when lives get low). |
| `towerShot` · ranger | `arrowShot` (or `arrowCrit` if `crit`) | Crit flag drives the brighter ping. |
| `towerShot` · mortar | `mortarLaunch`, then `mortarExplosion` at +550 ms | `MORTAR_FLIGHT_MS` — tune if the renderer's shell flight differs. |
| `towerShot` · frost | `frostCast` (0.9), then `frostChill` at +110 ms (0.55) | `FROST_CHILL_DELAY_MS`. |
| `towerShot` · storm | `lightningChain` | Gain rises slightly with `targetIds.length` (1–4+ hops). |
| `towerShot` · hex | `hexCast` (0.9), then `hexPoison` at +120 ms (0.55) | `HEX_POISON_DELAY_MS`. |
| `towerShot` · ward | — | Ward towers never fire; support aura is visual. |
| `towerPlaced` | `towerPlace` | UI priority. |
| `towerUpgraded` | `towerUpgrade` | UI priority; mastery upgrades use the same flourish. |
| `towerSold` | `towerSell`, then `coin` at +80 ms (gain 0.5) | UI priority. |
| `abilityCast` · nova | `abilityNova` | Full burst at cast time. |
| `abilityCast` · starfall | `abilityStarfallCast` | Charge rising shimmer while the star shard falls. |
| `abilityCast` · rally | `abilityRally` | Horn fanfare + warm swell + drums. |
| `abilityImpact` · starfall | `abilityStarfallImpact` | Impact boom when the shard lands. |
| `abilityImpact` · nova / rally | — | Already voiced at `abilityCast`. |
| `bossSummon` | `bossSummon` | Eerie swell + D/E♭ cluster. |
| `bossEnrage` | `bossEnrage` | Rising snarl + sub impact. |
| `error` | `uiError` | Soft muted double-thunk; 240 ms min gap. |

Music changes are **not** triggered by `handleGameEvents` (the app's `musicModeFor` owns that). `lifeLost`,
`uiConfirm`, `uiBack`, `uiToggle`, `uiHover`, `uiClick`, `coin` and many others are also directly callable via
`playSfx` for moments not represented by GameEvents (e.g. a `data-sfx="uiConfirm"` button).

---

## 7. Throttling, budgets & humanisation

Three layers keep a 100-enemy wave from flooding the mix:

1. **Per-SFX minimum gap** (`SFX_MIN_GAP_MS`) — identical cues cannot restart faster than the gap.
2. **Combat budget** (`COMBAT_BUDGET = { windowMs: 100, max: 5 }`) — at most 5 *combat* cues (arrows, deaths,
   bolts, explosions, …) start in any 100 ms window. UI, critical and boss/ability cues are exempt from this budget
   (but still gap-throttled).
3. **Concurrency guard** — `MAX_CONCURRENT_SFX = 24`; combat cues are dropped once 24 tracked SFX voices are active,
   and no voice at all may start above the hard cap of 40. Voices are tracked by their recipe duration.

Then **humanisation**: non-UI cues get ±3 % pitch and ±5 % level jitter from a seeded PRNG; enemy deaths add a
per-type pitch ratio; `towerShot` storm gain scales with chain hops. UI cues are exact (no jitter) and sit outside
the combat budget.

`mapGameEvent` (pure) → engine `fireCue` gate (`SfxThrottle.tryAcquire` → concurrency → jitter → `playSfxVoice`).

**Per-name minimum gaps (ms):**

| SFX | Gap | SFX | Gap | SFX | Gap |
| --- | --- | --- | --- | --- | --- |
| `uiClick` | 45 | `uiHover` | 55 | `uiConfirm` | 110 |
| `uiBack` | 70 | `uiError` | 240 | `uiToggle` | 60 |
| `towerPlace` | 80 | `towerUpgrade` | 90 | `towerSell` | 90 |
| `coin` | 70 | `arrowShot` | 80 | `arrowCrit` | 100 |
| `mortarLaunch` | 120 | `mortarExplosion` | 120 | `frostCast` | 105 |
| `frostChill` | 120 | `lightningChain` | 120 | `hexCast` | 110 |
| `hexPoison` | 130 | `enemyDeath` | 58 | `enemyDeathHeavy` | 95 |
| `enemyLeak` | 110 | `lifeLost` | 220 | `bossDeath` | 400 |
| `waveHorn` | 350 | `waveClear` | 350 | `bossRoar` | 500 |
| `bossEnrage` | 500 | `bossSummon` | 350 | `abilityNova` | 250 |
| `abilityStarfallCast` | 250 | `abilityStarfallImpact` | 200 | `abilityRally` | 350 |
| `victoryStinger` | 900 | `defeatStinger` | 900 | | |

Priority classes (`SFX_PRIORITY`): **ui** = all `ui*`, `towerPlace`, `towerUpgrade`, `towerSell`, `coin`;
**combat** = `arrowShot`, `arrowCrit`, `mortarLaunch`, `mortarExplosion`, `frostCast`, `frostChill`,
`lightningChain`, `hexCast`, `hexPoison`, `enemyDeath`, `enemyDeathHeavy`; **critical** = everything else
(`enemyLeak`, `lifeLost`, `bossDeath`, `waveHorn`, `waveClear`, `bossRoar`, `bossEnrage`, `bossSummon`,
`ability*`, `victoryStinger`, `defeatStinger`).

`SfxThrottle` is a standalone, clock-injected class (`tryAcquire(name, nowMs, priority?)`) so the policies are unit
tested without WebAudio. A blocked cue does not advance its gap or consume the combat budget.

---

## 8. Volumes, mute & defaults

| Setting | Recommended default | Notes |
| --- | --- | --- |
| `musicVolume` | **0.62** (UI slider 62 / 100) | `audio.setMusicVolume(settings.musicVolume / 100)`; clamped 0..1. |
| `sfxVolume` | **0.72** (UI slider 72 / 100) | `audio.setSfxVolume(settings.sfxVolume / 100)`; clamped 0..1. |
| `muted` | **false** | `audio.setMuted(settings.muted)`. |

These `AUDIO_DEFAULTS` mirror `src/state/storage.ts` (`defaultSettings()`: music 62, sfx 72, muted false). The engine
starts with those defaults, so sound is already sensible even before the first settings effect runs. Both buses are
linear in the 0..1 value with smoothing; music and SFX include their reverb returns in the same bus, so a slider at
0 (or mute) is true silence. Sliders can be applied live — changes ramp smoothly with no clicks.

Gain staging (all before the compressor): master 0.9 · music bus 0.85 × user · SFX bus 0.95 × user · SFX reverb
send 0.4 → SFX hall (2.0 s, return 0.62 into SFX bus) · music hall (2.9 s, return 0.75 into music bus) · master
highpass 28 Hz → compressor (threshold −13 dB, knee 18, ratio 4, attack 8 ms, release 320 ms) → soft-clip
WaveShaper (`tanh(0.85·x)`, 2× oversampling) → analyser → destination.

---

## 9. Unlock, autoplay policy & graceful fallback

- **No AudioContext before a gesture.** `playMusic` before unlock only stores the requested mode. `playSfx` and
  `handleGameEvents` before unlock are silent no-ops. Nothing in the module constructs an `AudioContext` at import
  time, so browsers show no autoplay warning.
- `unlock()` creates the context (`new AudioContext({ latencyHint: 'interactive' })`, with `webkitAudioContext`
  fallback), builds the graph and resumes it. It is idempotent, safe to call from any input handler, and catches every
  error. Because the context is created synchronously inside `unlock()`, calling `void audio.unlock(); audio.playSfx('uiClick')`
  from the same gesture handler still schedules the click (it starts as soon as the context resumes).
- If `playMusic` was called before unlock (e.g. App's effect calls `playMusic('menu')` on mount), the pending mode
  starts automatically when the context reaches `running` (from `unlock()` or a `statechange` event).
- **No WebAudio** (`AudioContext`/`webkitAudioContext` missing, creation throws, resume rejects, context closed):
  all methods remain safe no-ops. `getDiagnostics().contextState` is `'none'`; `getOutputLevel()` returns zeros. This
  is exactly what happens when importing the module in Node/Vitest.
- **Suspended/interrupted contexts** (mobile backgrounding, OS audio device changes): `unlock()` on the next gesture
  resumes; the `statechange` listener restarts a pending mode when the context returns to `running`. If a session
  was already sounding, its scheduler picks up on the next tick.
- **Hidden tab:** the timer may be throttled; the scheduler skips forward rather than scheduling a burst of stale
  bars. Music may briefly gap if the browser throttles timers to 1 Hz for long periods; this is normal and harmless.
- **Closed context:** `unlock()` detects `state === 'closed'`, tears down the old graph and creates a fresh context.

---

## 10. Module map & signal flow

| File | Responsibility |
| --- | --- |
| `src/audio/index.ts` | Public entry: `audio` singleton, auto UI feedback, HMR disposal, re-exports. |
| `src/audio/types.ts` | Public types, `SFX_NAMES`, aliases, `resolveSfxName`, `AudioEngine`, `AUDIO_DEFAULTS`, music mode metadata. |
| `src/audio/engine.ts` | `AudioEngineImpl`: context lifecycle, master/reverb buses, `unlock`, volume/mute, session management, SFX gate (`fireCue`), delayed cues, diagnostics, `dispose`. |
| `src/audio/music.ts` | Six original scores (`scheduleMenu/Campaign/Battle/Boss/Victory/Defeat`), `MUSIC_DEFS`, `MUSIC_SCORE_META`, `MusicSession` (look-ahead bar scheduler, crossfades, wind). |
| `src/audio/synth.ts` | Procedural instruments: `playPluck`, `playBell`, `playPad`, `playChoir`, `playSpiccato`, `playLead` (horn/string), `playBrassSwell`, `playBass`, `playDrum`, `playNoise`, `startWind`; shared `VoiceBus`. |
| `src/audio/sfx.ts` | SFX recipes (`playSfxVoice`), `SFX_LEVEL_TRIM`. |
| `src/audio/events.ts` | `mapGameEvent`, `SfxThrottle`, priority/gap/budget tables, delay constants. |
| `src/audio/dsp.ts` | Note/frequency maths, seeded PRNG, generated noise/wind/reverb buffers, soft-clip curve, context discovery. |
| `src/audio/ui.ts` | `attachUiFeedback`: gesture unlock + UI click/hover/toggle automation + `data-sfx` overrides. |
| `src/audio/audio.test.ts` | 23 Vitest logic/no-op tests (mapping, throttle, tables, Node fallback). |

Signal flow:

```
 MusicSession 1..N ──(session out)─────────────────────────────┐
     └─ sends ─ reverbIn ─ HP180 ─ LP3600 ─ convolver(2.9 s) ─ return 0.75 ─┐
                                                             musicBus (0.85×music) ─┐
 SFX voices ─(dry)─────────────────────────────────────────────┐                 │
     └─ sends ─ sfxSend 0.4 ─ reverbIn ─ HP220 ─ LP4200 ─ conv(2.0 s) ─ 0.62 ─┐   │
                                                             sfxBus (0.95×sfx) ─┤   │
                                                                                  ▼   ▼
        master (0.9, 0 when muted) ─ HP 28 Hz ─ compressor ─ soft clip ─ analyser ─ destination
```

All buffers are generated at unlock time: a 2 s white-noise source, a 7 s seamless stereo pink-noise wind bed, and
two decaying stereo reverb impulse responses (dark filtered noise + a few early reflections). No network or file
requests are made for audio.

---

## 11. QA & measured levels

### 11.1 Automated checks

```powershell
# logic tests (Node, no AudioContext)
npx vitest run src/audio/audio.test.ts

# typecheck (app project)
npx tsc --noEmit -p tsconfig.app.json
```

- **Vitest:** 23/23 tests pass (`src/audio/audio.test.ts`) — note maths, volume coercion, PRNG determinism, SFX name
  tables / aliases / priorities / gaps, all six music meta entries, event mapping for every `GameEvent` variant,
  throttle gap/budget/reset behaviour, a synthetic 100-enemy flood check, and engine no-op safety in Node (including
  invalid volumes, malformed event batches, unknown SFX names, dispose/re-unlock).
- **TypeScript:** no errors in `src/audio/**`. (At the time of writing the only remaining `tsconfig.app.json` errors
  are outside audio: `src/game/engine.test.ts` importing `node:fs` without node types, and a type comparison in
  `src/render/towers/ranger.ts`; both belong to other owners.)
- **Real-browser harness (temporary, deleted before hand-off):** a small page served by the project's Vite dev server,
  driven by Playwright Core + system Chrome (headless, `--mute-audio`), clicked a real "Unlock" button, then sampled
  `audio.getOutputLevel()` while playing every music mode, every SFX, a synthetic 100-enemy flood, crossfades,
  mute, volume, stop and dispose/re-unlock. Report numbers are in §11.2. `preUnlock.contextState = 'none'` →
  `postUnlock.contextState = 'running'`; no page errors.
- **Real-app integration smoke (headless Chrome, 1440×900):** loaded the running Vite app → title screen →
  "New Vigil" → campaign screen → "Begin Vigil" → in-game HUD → "Call wave". Before the first click there was **no**
  AudioContext at all; after the first trusted click on "New Vigil" exactly one AudioContext existed and was
  `running` (48 kHz); it was still `running` (currentTime ≈ 12 s) after the first wave began. Zero page errors; the
  only console messages were the app's automatic `/favicon.ico` 404 (not audio-related — `index.html` has no favicon).
  This confirms the App wiring (`unlock`, `playMusic`, volume setters, `handleGameEvents`) plus the auto UI feedback
  work together in the real shell.

### 11.2 Measured output levels

Measured at the final master analyser (after soft clip), at default settings (music 0.62, SFX 0.72, unmuted), 11 s
sampling per mode after a 1.5–2.4 s warm-up; peak is the worst 2048-sample peak, RMS values are 0..1 linear
(0.1 ≈ −20 dBFS).

**Music** — 11 s sample per mode after warm-up, default settings (linear 0..1; `dBFS = 20·log10(value)`):

| Mode | Peak | Avg RMS | Max RMS (short-term) | Comment |
| --- | --- | --- | --- | --- |
| `menu` | 0.237 | 0.086 | 0.111 | Sustained pad/drone: gentle, consistent bed. |
| `campaign` | 0.402 | 0.063 | 0.208 | Arpeggio/horn transients peak higher; average sits behind menu. |
| `battle` | 0.499 | 0.059 | 0.185 | Drum/frame transients; average leaves room for combat SFX. |
| `boss` | 0.562 | 0.072 | 0.213 | Loudest score (war drums, brass, crashes), still < 0.6 peak. |
| `victory` | 0.256 | 0.082 | 0.116 | Warm, sustained; no spiky transients. |
| `defeat` | 0.244 | 0.085 | 0.109 | Slow, sustained lament. |

The six modes average between ≈ 0.059 and 0.086 RMS at the same slider value (perceived loudness is fairly even; the
battle/boss mixes trade sustained RMS for transient drums). No music-only peak exceeded 0.562.

**SFX** — each played alone at default settings, music stopped; peak / RMS sampled over the recipe's main body
(0.8 s window; 1.6 s for boss death and stingers):

| SFX | Peak | RMS | SFX | Peak | RMS | SFX | Peak | RMS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `uiClick` | 0.151 | 0.003 | `uiHover` | 0.038 | 0.001 | `uiConfirm` | 0.110 | 0.012 |
| `uiBack` | 0.069 | 0.006 | `uiError` | 0.169 | 0.009 | `uiToggle` | 0.091 | 0.002 |
| `towerPlace` | 0.270 | 0.015 | `towerUpgrade` | 0.170 | 0.020 | `towerSell` | 0.107 | 0.008 |
| `coin` | 0.094 | 0.005 | `arrowShot` | 0.084 | 0.002 | `arrowCrit` | 0.096 | 0.003 |
| `mortarLaunch` | 0.276 | 0.012 | `mortarExplosion` | 0.436 | 0.030 | `frostCast` | 0.180 | 0.007 |
| `frostChill` | 0.052 | 0.004 | `lightningChain` | 0.266 | 0.009 | `hexCast` | 0.215 | 0.009 |
| `hexPoison` | 0.093 | 0.007 | `enemyDeath` | 0.173 | 0.005 | `enemyDeathHeavy` | 0.286 | 0.016 |
| `enemyLeak` | 0.347 | 0.021 | `lifeLost` | 0.216 | 0.019 | `bossDeath` | 0.545 | 0.048 |
| `waveHorn` | 0.254 | 0.065 | `waveClear` | 0.190 | 0.025 | `bossRoar` | 0.483 | 0.074 |
| `bossEnrage` | 0.303 | 0.026 | `bossSummon` | 0.269 | 0.036 | `abilityNova` | 0.419 | 0.026 |
| `abilityStarfallCast` | 0.146 | 0.029 | `abilityStarfallImpact` | 0.509 | 0.065 | `abilityRally` | 0.214 | 0.044 |
| `victoryStinger` | 0.271 | 0.062 | `defeatStinger` | 0.275 | 0.043 | | | |

Quiet-by-design layers (`uiHover`, `frostChill`, `hexPoison`, `arrowShot`) sit well below their lead sounds; the big
moments (`bossDeath`, `bossRoar`, `abilityStarfallImpact`, `mortarExplosion`) peak at ≈ 0.44–0.55. Every SFX is
audible, none clips.

**Synthetic 100-enemy wave** — 90 frames (≈ 1.5 s + 1.2 s tail): 100+ deaths, ranger shots/crits, mortar, frost,
storm (4 hops), hex, nova, starfall cast+impact, boss enrage, at default volumes:

| Scenario | Peak | Avg RMS | Max RMS | SFX starts | Throttled | Dropped (cap) | Voices at end |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SFX only | 0.676 | 0.145 | 0.284 | 73 | 209 | 13 | 3 |
| With `battle` music | 0.718 | 0.159 | 0.285 | 71 | 213 | 11 | 3 |

The throttle + budget absorbed ~75 % of cue attempts; playback stayed well under clipping (peak < 0.72) even in the
worst-case overlap, and the active-voice count returned to 3.

**Controls** — measured in Chrome:

| Check | Result |
| --- | --- |
| Volume proportionality (`menu`, 0.62 / 0.30 / 0.10 / 0.00) | RMS 0.087 / 0.046 / 0.014 / **0.000** (peak 0 at 0) |
| `setMuted(true)` while `boss` plays | output peak 0, RMS 0; `musicMode` stays `boss`; unmute restores peak 0.50 / RMS 0.075 |
| `setSfxVolume` 0.72 → 0.24 on `waveClear` | peak 0.199 → 0.070 (≈ 0.35×, includes reverb) |
| `stopMusic()` during `battle` | before avg RMS 0.065 → after 1 min later sample RMS 0.00002; `musicMode: null` |
| `dispose()` then `unlock()` | `running` → `none` (`unlocked: false`) → `running`; volume prefs retained |
| Unlock from trusted click | `contextState: 'none'` → `'running'`, `unlocked: true`; first click also plays `uiClick` |
| Crossfade run (battle → boss → victory; 100 ms samples, 15 s) | mode `boss` → `victory`; **0** near-silent samples (RMS never < 0.004); max peak 0.501 |
| Errors | no page errors; the only console noise was the temporary harness page's automatic `/favicon.ico` 404 (not audio) |

Headroom summary: music-only peaks stay below ≈ 0.55; the loudest individual SFX (mortar explosion, boss death,
starfall impact, boss roar) peak around 0.5; the 100-enemy synthetic flood peaks around 0.7. No measurement
approached 1.0 (clipping), and the master compressor + soft clip provide further safety. Volume 0 / muted produce
exact zero output (verified).

### 11.3 Verified behaviours (harness)

- `unlock()` from a real pointerdown creates a running context (`contextState: 'none'` → `'running'`), and the first
  click also voices `uiClick` via the auto UI feedback.
- All six music modes start, report the expected `musicMode`, and keep scheduling across multiple bars/loops without
  exceptions.
- `playMusic` crossfades (battle → boss → victory sampled every 100 ms: mode switches, levels never spike or drop to
  silence mid-fade).
- `stopMusic()` fades to silence; `getMusicMode()` becomes `null`.
- `setMuted(true)` → output exactly 0; unmute restores the previous level.
- `setMusicVolume` is proportional (menu RMS at 0.62 / 0.3 / 0.1 / 0 → ≈ 0.087 / 0.046 / 0.014 / 0); SFX volume
  scales the dry+wet SFX likewise.
- `dispose()` → `contextState: 'none'`, `unlocked: false`; following `unlock()` → `'running'` again.
- A synthetic 100-enemy wave (100 deaths, rangers, mortars, frost, storm, hex, nova, starfall, bossEnrage over ~1.5 s)
  produced bounded starts and a peak below 0.8, with throttle/drop counters rising and `activeSfxVoices` returning to
  a handful.

### 11.4 Re-tuning & extending

- Music trim: `MusicDef.gain` in `src/audio/music.ts`; per-voice levels live in each `schedule*` function and the
  instrument defaults in `src/audio/synth.ts`.
- SFX trim: `SFX_LEVEL_TRIM` in `src/audio/sfx.ts`; recipes are ordinary functions using the shared instruments, so
  new sounds are a new `case` + a new `SFX_NAMES` entry (TypeScript will then require gap/priority/trim completeness
  through the `Record<CanonicalSfxName, …>` tables).
- Throttle tuning: `SFX_MIN_GAP_MS`, `COMBAT_BUDGET`, `MAX_CONCURRENT_SFX` in `src/audio/events.ts`.
- To add a music mode: extend `MusicMode`, `MUSIC_MODES`, `MUSIC_DEFS`, `MUSIC_SCORE_META`, `MUSIC_MODE_INFO`, write a
  `scheduleBar`, and add it to `crossfadeOutSeconds` if it needs special fades. Music mode selection also lives in
  `musicModeFor` in `App.tsx` (lead-owned).

---

## 12. Caveats & known limitations

- **SFX only, no per-unit positional panning.** `GameEvent` positions are not used to pan SFX; voices use designed
  stereo placement (plus small variation). Ambient background music and a front-facing mix were chosen over a 3D
  field for clarity and to avoid HRTF cost. `playSfx` has no position parameter by contract.
- **Mortar explosion timing is a constant.** `MORTAR_FLIGHT_MS = 550` assumes the renderer's shell takes roughly
  that long. If the visual flight time changes, update the constant; the SFX map remains pure.
- **Abilities and bosses rely on engine event ordering.** `abilityCast` → `abilityImpact` for starfall is assumed; if
  an engine ever emitted only `abilityImpact`, the charge sound would be skipped. The current engine emits both (and
  `audio.test.ts` asserts the mapping).
- **Hover sounds are ever-present.** They are deliberately very quiet (≈ 0.03 peak) and gap-throttled; pass
  `{ hovers: false }` to `attachUiFeedback` (and edit the index call) if they feel distracting on a particular
  layout.
- **Shared engine:** calling `dispose()` while another part of the app is still using the singleton will silence
  sound until the next `unlock()`/`playMusic`. It is recoverable and documented above.
- **Browser support:** modern Chrome/Edge/Firefox/Safari with WebAudio (AAC). `StereoPannerNode` is guarded and falls
  back to centred mono; `AudioContext` has a `webkitAudioContext` fallback; no AudioWorklet or experimental APIs are
  used. Very old browsers without `AudioContext` simply get no sound.
- **HTML5 audio is never used**; audio is unavailable in non-DOM/test environments by design (the module still
  imports and runs).
- **Seed / determinism:** audio humanisation uses its own seeded PRNG; it never touches `Math.random` in gameplay
  logic. Repeating a mode produces the same sequence of small variations per session seed — variety comes from
  composition, not from unpredictability.
- **Headless/Automation:** headless Chrome with `--mute-audio` still runs the whole graph (measured via the
  analyser); real-device loudness will vary with OS/browser output gain. The measured peaks are conservative.
- **Bundle size:** the audio layer is pure TypeScript with no assets; it adds no network requests. Two convolution
  reverbs (2.9 s + 2.0 s stereo) are the main CPU cost and are comfortably within desktop budgets; a low-end mobile
  device may prefer a shorter music hall via `buildHall(...)` constants.
