# Azur Lane · Chibi Survivors

A survivor-like roguelite (Vampire Survivors / Brotato loop) starring the chibi
sprites from Azur Lane. Differentiated hull classes (torpedoes, autocannons,
heavy salvos, homing aircraft), weapon evolutions, scripted wave director,
elites, boss patterns, and instant save & continue.

Built with **Phaser 4 + TypeScript + Vite**, shipped as a static site.

![status](https://img.shields.io/badge/status-v0.2.0%20playable-4fd1ff)
![engine](https://img.shields.io/badge/engine-Phaser%204.3-8fe3ff)
![lang](https://img.shields.io/badge/lang-TypeScript-3178c6)

> Fan project for learning and prototyping. Azur Lane and all character art are
> (c) Manjuu / Yongshi / Yostar. This repository ships **code only** — game art
> is downloaded locally by a script and is never committed.

## Quick start

```bash
npm install
npm run fetch:chibi   # one-time: downloads 32 chibi sprites (~1.4 MB)
npm run dev           # http://localhost:5173
```

`npm run build` runs `tsc --noEmit` and produces `dist/`.

Requirements: Node 18+ and Python 3.9+ with Pillow (`pip install pillow`) for
the asset script.

## Controls

| Input | Action |
| --- | --- |
| `WASD` / arrow keys | Move ship |
| Touch drag (left screen) | Dynamic floating virtual joystick |
| Mouse click on card, or `1` `2` `3` | Pick an upgrade card |
| `Esc` or `P` | Open / close the pause menu |
| HUD button `💾 Save` | Snapshot run progress manually |
| HUD button `⏸ Pause` | Open the pause menu |
| `R` | Restart after death or from the pause menu |
| `Enter` / `Space` | Start game from settings screen |

Language can be configured in settings as **Auto / English / 中文**; append
`?lang=zh` or `?lang=en` to force a locale for a single session.

## Hull classes & weapons

Every ship has a dedicated hull classification that dictates its playstyle:

| Hull | Archetype | Combat Signature | Representative Starters |
| --- | --- | --- | --- |
| **DD** (Destroyer) | Torpedo Spread | High speed, short-range 3-torpedo spread with heavy burst damage | Laffey, Javelin, Ayanami, Z23 |
| **CL / CA** (Cruiser) | AP Autocannon | High-velocity armor-piercing tracer bullets that penetrate ranks | Belfast, Takao, Cleveland, Eugen |
| **BB** (Battleship) | Heavy Salvo | Colossal explosive artillery salvos with area splash damage | Bismarck, Tirpitz, Nagato, Hood |
| **CV** (Carrier) | Air Wing | Launches homing fighter/bomber aircraft that circle and dive | Enterprise, Taihou, Akagi, Shinano |

### Weapon evolutions

Upgrading your hull's core capability unlocks ultimate weapon evolutions in
the level-up pool (highlighted with glowing gold borders):

- **DD ★ Rainbow Oxygen Torpedo**: Unleashes a devastating 5-torpedo fan of
  super-cavitating rainbow torpedoes with immense penetration.
- **CL ★ Triple 152mm Laser Array**: Fires a nearly continuous high-frequency
  laser beam barrage cutting through entire enemy waves.
- **BB ★ 460mm Cataclysm Battery**: Rains apocalyptic explosive shells creating
  huge fiery shockwaves that annihilate clustered fleets.
- **CV ★ Hellcat Strike Wing**: Deploys a full 4-plane heavy bomber strike
  squadron executing synchronized dive runs.

## Wave Director & Elite Sirens

Runs are orchestrated with scripted peaks, swarms and boss events:

- **Siren Swarms**: Dense clusters of high-speed scouts rushing the fleet.
- **Elite Sirens** with visual auras and modifiers:
  - `Swift` (Yellow aura): +60% movement speed with sudden charges.
  - `Shielded` (Cyan aura): Energy barrier absorbing 50% damage until shattered.
  - `Splitting` (Purple aura): Divides into 3 fast units upon defeat.
  - `Explosive` (Red pulsing aura): Detonates on destruction dealing area blast damage.
- **Flagship Bosses**:
  - Enters **Phase 2 (Enrage)** at 50% HP with red aura flare and speed burst.
  - Periodic telegraphed radial Siren bullet barrages that must be dodged.
  - Defeating a Flagship triggers a satisfying 60ms hit-stop micro-freeze and
    room-clearing explosion.
- **Storm Sea Sea Shift**: At 90 seconds, rain particles roll in with distant
  thunderclaps and ambient lightning flashes.

## Save data & continue

Everything persists in `localStorage` under `azl-chibi-survivors/v1`:

- **Settings** — language, sound effects and screen-shake preference.
- **Records** — runs, best survival time, best kill count, lifetime totals, and
  a 12-entry history of recent sorties. Per-ship best records are displayed in
  the roster selector.
- **Resumable run** — the active sortie is snapshotted every 5 seconds, upon
  each level-up, and whenever you pause. Closing the browser or clicking
  `Save & Exit` lets you seamlessly `Continue` from the roster screen.
- **Manual Save & Pause** buttons on the top-right HUD with animated toast
  confirmation pills.

## Presentation & audio

- **Silky-smooth camera follow**: Camera locks rigidly to the ship (`lerp 1, 1`),
  eliminating floating jitter, rubberbanding, and motion sickness.
- **TileSprite arena floor**: Ground is rendered using GPU-wrapped hardware
  textures, avoiding 1px line shimmering.
- **Procedural WebAudio**: Shot, torpedo, heavy cannon, aircraft drone, blast,
  hit, kill, pickup, level-up, and defeat SFX are synthesised at runtime via
  WebAudio. No external audio files or copyright encumbrances.
- **Ambient Oceanic Synth BGM**: Soft generative pentatonic chord sequences and
  filtered wave swells roll continuously in the background.

## Project layout

```
tools/fetch_chibis.py       asset pipeline: wiki API -> download -> trim -> manifest
public/chibi/               generated sprites (git-ignored)
src/data/chibis.json        committed manifest of ship ids, names, dimensions
src/game/audio.ts           procedural WebAudio sound effects & ambient ocean BGM
src/game/ships.ts           hull class stats (DD, CL, BB, CV) & weapon profiles
src/game/waves.ts           scripted wave director, elite modifiers & event timeline
src/game/strings.ts         all player-facing copy (en + zh)
src/game/save.ts            localStorage save: settings, records, run snapshot
src/game/types.ts           palette, shared stats, layout types
src/scenes/SettingsScene.ts language / sound / shake / progress entry screen
src/scenes/StartScene.ts    roster grid, hull tags, per-ship records, continue button
src/scenes/GameScene.ts     combat loop, weapons, waves, elites, boss, HUD, touch stick
docs/ROADMAP.md             phased plan, completed milestones, technical architecture
```

## License

Source code is MIT (see [LICENSE](LICENSE)). Game assets are not covered by that
license and are not distributed here.
