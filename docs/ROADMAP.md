# Roadmap — Azur Lane Chibi Survivors

A survivor-like roguelite (Vampire Survivors / Brotato loop) starring the chibi
sprites from Azur Lane. Browser-first, built with TypeScript + Phaser 4, shipped
as a static site.

This document is the working plan: what exists, what comes next, and why.

---

## 1. Context

| Item | Decision |
| --- | --- |
| Genre | Action roguelite, auto-attack, 10–15 minute runs |
| Platform | Web (desktop first, touch later), static hosting on Cloudflare Pages |
| Engine | Phaser 4.3 (`phaser` 4.x, Arcade physics) |
| Language | TypeScript, Vite build |
| Art | Azur Lane chibi sprites, 150 px tall, transparent PNG |
| Code / docs language | English |
| In-game copy | English default, Chinese available (`?lang=zh` or browser locale) |
| License | MIT for code; game assets remain (c) Manjuu / Yongshi / Yostar and are **not** redistributed in this repo |

### Why Phaser 4

- Ships physics, cameras, particles, input, and scene management — the whole
  survivor loop without writing a renderer.
- TypeScript-native, tiny integration cost, `vite build` → static files.
- 60 fps with 130+ sprites verified on this prototype; the ceiling is well above
  the design target.

Rejected: `PixiJS` (would need a hand-written game loop), `rot.js` (only useful
for grid roguelikes, not this genre), `Godot 4` (heavier toolchain, bigger web
payload, worse for agent-driven iteration).

---

## 2. Current state (v0.1, playable)

- 32 playable chibis, roster grid on the title screen.
- Auto-target shooting, 3 enemy archetypes, elite boss every 45 s.
- 9 upgrade cards, three-choice level-ups with chained level handling, plus
  uncapped fallback cards so the panel never runs out.
- HP/XP/timer/kill HUD, hit flash, camera shake, death screen with stats,
  personal-best flag and restart.
- Settings screen (language, sound, screen shake, progress, reset save) shown
  before ship selection.
- Procedural WebAudio sound effects: fire, hit, kill, pickup, level-up, damage,
  boss siren, defeat, UI clicks — no audio assets.
- 2x internal rendering with camera zoom and resolution-matched text, so the
  canvas stays crisp when the browser scales it up.
- Save system in `localStorage`: settings, lifetime/per-ship records, run
  history, and a resumable mid-run snapshot (`Continue`).
- Asset pipeline: `tools/fetch_chibis.py` reads the community wiki MediaWiki API,
  downloads `<Ship>Chibi.png`, trims transparent padding, writes
  `src/data/chibis.json`.

Known gaps: every ship plays identically, one arena, no audio, keyboard only,
assets are fetched rather than shipped.

---

## 3. Design pillars

1. **Recognizable.** Each ship class must *feel* like its Azur Lane counterpart
   at a glance — torpedo spreads, main-gun salvos, carrier planes.
2. **Readable.** Screen can hold 150 chibis; hostile ring, ally ring, and
   silhouette must stay legible at a glance.
3. **Short runs, fast restarts.** A run is 10–15 minutes; death → new run in
   under 3 seconds.
4. **No asset redistribution.** The repo ships code and a fetch script, never
   game art.

---

## 4. Phases

### Phase 1 — Ship identity (next up)

The single biggest missing piece: right now Laffey and Bismarck shoot the same
bullet. Split by hull class, derived from a static class table shipped with the
roster.

| Class | Weapon behaviour | Signature |
| --- | --- | --- |
| DD (destroyer) | Fast, short-range spread of 3 torpedoes | High DPS, must close in |
| CL / CA (cruiser) | Rapid single shots, small pierce | Sustained, safe |
| BB (battleship) | Slow heavy salvo, splash damage | Burst, punishes positioning |
| CV (carrier) | Homing planes that orbit then dive | Auto-aim, ignores walls |

Tasks:

- [x] `src/game/ships.ts`: id → `{ class, baseDamage, baseRate, projectile }`
- [x] Projectile behaviours as small data-driven strategies (`spread`, `salvo`,
      `homing`), not subclasses.
- [x] Splash damage + damage falloff for BB.
- [x] Homing flight for CV (simple steering, no pathfinding).
- [x] Hull classes mapped to all 32 ships with starter icons and HUD badges.
- [x] Balance pass: distinct speeds, HP pools and reload tempos per class.

Definition of done: two runs with different starters feel mechanically
different, and the HUD reports the weapon type.

### Phase 2 — Content and pacing

- [x] Wave director: scripted peaks/valleys, swarms and pincers (`src/game/waves.ts`).
- [x] Elites with modifiers: `swift`, `splitting`, `shielded`, `explosive`.
- [x] Atmospheric storm transition (rain particles, thunderclaps, lightning flashes).
- [x] Boss patterns: telegraphed Siren bullet barrage, enrage phase at 50% HP.
- [x] Upgrade pool expansion: class-specific cards (Oxygen Torpedo, High-Angle, Super-Heavy Shells, Air Superiority).
- [x] Weapon evolution combos (Rainbow Torpedo, 152mm Laser Array, 460mm Cataclysm, Hellcat Wing).
- [x] Meta progression: `localStorage` settings, records, run history and a
      resumable run snapshot.
- [x] In-game pause menu & manual HUD save button.
- [x] Floating rising damage numbers & 60ms boss kill hit-stop.

Definition of done: a full 12-minute run has at least three difficulty spikes
and two meaningful build decisions.

### Phase 3 — Asset fidelity (Spine)

The original chibis are Spine skeletons inside Unity AssetBundles. Static
frames plus procedural motion already read well, but real animation is the
endgame.

Path:

1. `pip install azlassets` → download the client's asset bundles (~2 GB).
2. Export `skel` + `atlas` + `png` with AssetStudio or UnityPy.
3. Play them in the browser:
   - **Option A** — `@esotericsoftware/spine-*` runtime alongside Phaser
     (render Spine to a texture, or run a Pixi overlay).
   - **Option B** — bake each animation to a sprite sheet at build time and
     keep the Phaser-only renderer.
4. Verify the skeleton version matches the runtime (Azur Lane ships older
   Spine data; may require an older runtime build).

Decision gate: bake (Option B) unless the animation set is dynamic per-ship.
Baking keeps one renderer, one asset pipeline, and a smaller payload.

Do not commit extracted `.skel`/`.atlas` files.

### Phase 4 — Feel, audio, access

- [x] Audio: WebAudio-synthesised SFX (shot, hit, kill, pickup, level-up, hurt,
      boss siren, defeat, UI).
- [x] Ambient music loop, generated the same way (pentatonic synth chords & sea swells).
- [x] HiDPI rendering: resolution-matched text and subpixel antialiasing.
- [x] Touch controls: floating virtual thumbstick on left screen.
- [x] Settings screen: language (auto / en / zh), sound, screen shake, records, reset.
- [x] In-game pause menu (Esc / P / HUD button) with resume, save progress, and save & exit.
- [x] Manual save button on the HUD with floating toast confirmation.
- [x] Damage numbers and hit-stop on boss kills.
- [x] Complete bilingual i18n (en + zh) across all systems.
      (Copy is already centralised; remaining work is new content.)
- [ ] Accessibility: colour-blind-safe hostile marker, reduced motion option.

### Phase 5 — Ship it

- [ ] GitHub Actions: build on push, deploy `dist/` to Cloudflare Pages.
- [ ] Custom domain via the existing `new_deploy` flow.
- [ ] OG image, favicon, short gameplay GIF in the README.
- [ ] Performance budget: < 15 MB initial payload (assets excluded), 60 fps on
      a mid-range laptop at 150 enemies.

---

## 5. Engineering conventions

- **Language**: English for identifiers, comments, docs, commit messages. All
  player-facing copy lives in `src/game/strings.ts` with `en` and `zh`.
- **Commits**: Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`), one
  logical change per commit.
- **Assets**: `public/chibi/*.png` is git-ignored; run `npm run fetch:chibi`
  after cloning. Only the manifest (`src/data/chibis.json`) is committed.
- **Structure**: scenes own presentation, `src/game/` owns rules and data. No
  gameplay constants inside scenes.
- **Checks before push**: `npm run build` (runs `tsc --noEmit` + Vite build) and
  a manual smoke run of the roster screen → combat → level-up → death.

---

## 6. Risks

| Risk | Mitigation |
| --- | --- |
| Copyright takedown of the repo | Never commit art; ship the fetch script only; keep the fan-project disclaimer |
| Spine version mismatch | Bake to sprite sheets (Option B) |
| Sprite crispness at large zoom | Chibis are 147 px; cap on-screen height at ~110 px or upscale with a nearest-neighbour shader |
| Scope creep in Phase 2 | Phase 1 ships first; content phases are additive and shippable at any point |

---

## 7. Open questions

1. English-default UI with a Chinese toggle — enough, or should Chinese stay the
   default?
2. How many starting ships for v0.2: 3 or 6?
3. Is a build/meta system wanted at all, or should runs stay self-contained?
4. GitHub Pages vs Cloudflare Pages for hosting (Cloudflare is already wired up
   in the workspace docs).

---

## 8. Milestones

| Version | Scope | Status |
| --- | --- | --- |
| v0.1 | Playable prototype, 32 chibis, one arena | shipped |
| v0.1.1 | Settings screen, bilingual UI, save/continue | shipped |
| v0.1.2 | Sound effects, crisp rendering, clickable upgrade cards | shipped |
| v0.2.0 | Ship classes (DD/CL/BB/CV), weapon evolutions, wave director, elites, boss patterns, virtual joystick, ambient BGM | shipped |
| v0.3.0 | Online 4-player P2P co-op, Phaser-free authoritative sim, 9 weapons / 9 passives / evolutions, difficulty presets + 17 custom knobs, final boss win condition, minimap, gamepad | shipped |
| v0.5.0 | Spine animation (baked sprite sheets) | research |
| v1.0.0 | Public Cloudflare Pages release with leaderboards | planned |
