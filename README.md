# Azur Lane · Chibi Survivors

A survivor-like roguelite (Vampire Survivors / Brotato loop) starring the chibi
sprites from Azur Lane. Auto-target shooting, walk-and-collect XP, three-choice
level-ups, and a flagship boss every 45 seconds.

Built with **Phaser 4 + TypeScript + Vite**, shipped as a static site.

![status](https://img.shields.io/badge/status-playable%20prototype-4fd1ff)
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

The game boots into a settings screen; pick a language there and press **Start**.

## Controls

| Input | Action |
| --- | --- |
| `WASD` / arrow keys | Move |
| Mouse click on a card, or `1` `2` `3` | Pick an upgrade |
| `Esc` or `P` | Open / close the pause menu |
| HUD button `💾 Save` | Manually snapshot run progress |
| HUD button `⏸ Pause` | Pause and open the menu |
| `R` | Restart after death or from the pause menu |
| `Enter` | Leave the settings screen |

Language can be set to **Auto / English / 中文** in settings; `?lang=zh` still
forces Chinese for a single session.

## Save data

Everything persists in `localStorage` under `azl-chibi-survivors/v1`:

- **Settings** — language, sound effects and screen-shake preference.
- **Records** — runs, best survival time, best kill count, lifetime totals, and
  a 12-entry history of recent sorties. The best record per ship is shown under
  the roster name.
- **Resumable run** — the active sortie is snapshotted every 5 seconds and on
  every level-up. If you close the tab mid-run, the roster screen offers
  `Continue` and restores time, level, XP, HP, upgrades and stats.
- **Reset save** clears all of the above (settings included).

Nothing leaves the browser; there is no account and no backend.

## How it plays

1. Pick a ship from the roster.
2. Your ship fires automatically at the nearest enemy — position is your only
   weapon.
3. Enemies drop XP gems; collect them to level up.
4. Every level-up pauses the action and offers three upgrades. When every capped
   upgrade is maxed, repeatable fallbacks (repair, damage, speed) keep the panel
   from running dry.
5. A flagship (oversized chibi with a red aura) spawns every 45 seconds.
6. Survive as long as you can; the death screen reports time, kills and level,
   and flags a new personal best.

## Presentation

The canvas renders at **2x the logical 960x540 grid** (`RENDER_SCALE` in
`src/game/types.ts`): the camera zooms by the same factor and every text object
renders its glyphs at that resolution, so the game stays sharp when the browser
scales it up instead of blurring a 960x540 canvas. UI is pinned to the camera by
a container that follows the world view each frame — `scrollFactor(0)` is avoided
because it also ignores camera zoom and breaks pointer hit-testing.

## Audio

All sound effects are synthesised with WebAudio at runtime (`src/game/audio.ts`)
— no audio files, no licensing questions. Fire, hit, kill, pickup, level-up,
damage, boss siren and death each have their own short voice, and every sound is
throttled per type so a screen full of enemies cannot flood the mixer. Audio
starts on the first click or keypress (browser autoplay rules) and can be turned
off in settings.

## Project layout

```
tools/fetch_chibis.py       asset pipeline: wiki API -> download -> trim -> manifest
public/chibi/               generated sprites (git-ignored)
src/data/chibis.json        committed manifest of ship ids, names, dimensions
src/game/audio.ts           procedural WebAudio sound effects
src/game/strings.ts         all player-facing copy (en + zh)
src/game/save.ts            localStorage save: settings, records, run snapshot
src/game/types.ts           palette, shared types
src/scenes/SettingsScene.ts language / shake / progress, entry point
src/scenes/StartScene.ts    roster grid, per-ship records, continue button
src/scenes/GameScene.ts     combat loop, waves, upgrades, boss, HUD, death screen
docs/ROADMAP.md             phased plan: ship classes, content, Spine assets, shipping
```

## Asset pipeline

The original chibis are Spine skeletons inside Unity AssetBundles. This project
uses the community wiki's pre-rendered static sprites instead
(`https://azurlane.koumakan.jp`, `<Ship>Chibi.png`), which keeps the prototype
dependency-free. `tools/fetch_chibis.py` pages through `Category:Chibi images`,
resolves a curated roster, downloads each file, trims the transparent border
with Pillow, and writes the manifest.

Want real animation? See Phase 3 of the roadmap: export `skel`/`atlas`/`png`
with `azlassets` + AssetStudio/UnityPy, then either play them with the official
Spine runtime or bake them into sprite sheets.

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md). Next up: per-class weapons so destroyers,
cruisers, battleships and carriers actually play differently.

## License

Source code is MIT (see [LICENSE](LICENSE)). Game assets are not covered by that
license and are not distributed here.
