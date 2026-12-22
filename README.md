# Azur Lane · Chibi Survivors

A survivor-like roguelite (Vampire Survivors / Brotato loop) starring the chibi
sprites from Azur Lane. Differentiated hull classes (torpedoes, autocannons,
heavy salvos, homing aircraft), weapon evolutions, scripted wave director,
elites, boss patterns, and instant save & continue.

Built with **Phaser 4 + TypeScript + Vite**, shipped as a static site.

![status](https://img.shields.io/badge/status-v0.3.0%20co--op-4fd1ff)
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
`npm test` runs headless balance and networking smoke tests.

Requirements: Node 18+ and Python 3.9+ with Pillow (`pip install pillow`) for
the asset script.

## Game modes

| Mode | How |
| --- | --- |
| **Solo sortie** | Main menu → Solo → pick ship, stage, difficulty |
| **Online co-op (2–4 players)** | Host: *Host Co-op Room* → share the 5-letter code or the invite link (`?room=CODE`). Friends: *Join Room* → enter code. Everyone picks a ship, readies up, host starts. |

Co-op is peer-to-peer WebRTC (PeerJS). There is no game server: the public
PeerJS broker only performs the handshake, then the host's browser runs the
authoritative simulation and streams compact binary snapshots (~20 Hz) to the
others. Clients send inputs, predict their own movement and interpolate
everything else. Works on GitHub Pages as-is. For players behind strict NATs,
build with a TURN server: `VITE_TURN_URL`, `VITE_TURN_USER`, `VITE_TURN_PASS`.

Co-op rules (genre standard, cf. Vampire Survivors / HoloCure / Brotato co-op):
shared XP and team level, every player chooses their own card, the run freezes
while anyone is choosing (with an auto-pick timer), downed ships are revived by
standing next to them, enemy HP scales per extra player, and every flagship
drops one evolution chest per player.

## Controls

| Input | Action |
| --- | --- |
| `WASD` / arrows / gamepad stick | Move |
| Touch drag | Floating virtual joystick |
| `Space` / `E` / gamepad A / ⚡ button | Ultimate |
| Click card or `1` `2` `3` | Pick upgrade · `R` reroll |
| `Esc` / `P` | Pause (online: pauses for everyone) |
| `Tab` (hold) | Scoreboard |

## Build system (roguelite loop)

- **Up to 4 weapons + 4 passive items**, 5 levels each, weighted three-card
  level-ups (owned items favoured; passives that unlock an owned weapon's
  evolution get a boost).
- **9 weapons**: the hull main gun (Torpedo / AP Autocannon / Main Battery /
  Air Wing) plus AA Barrage (aura), Escort Drones (orbit), Depth Charges
  (zones), Swarm Missiles (homing), Tesla Coil (chain lightning).
- **9 passives**: Firepower, Auto-Loader, Armor, Turbine, Magnet, Radar,
  Lucky Clover, Damage Control, Ammo Racks.
- **Evolutions**: max-level weapon + its paired passive, then open a chest
  dropped by an elite or flagship.
- **Pickups**: XP gems that merge when the floor is crowded, repair kits,
  magnet, screen-clearing bomb, gold, supply chests.
- **Enemies**: swarmers, line, tanks, ranged kiting Sirens, telegraphed
  chargers, elites with modifiers, a flagship every 2 minutes with barrage
  patterns and enrage, and the **Siren Arbiter** final boss when the run timer
  ends — defeating it is the win condition.
- **Events**: swarm rushes, encirclement rings, storm lightning (Solomon),
  EMP pulses (Mirror Sea), icebergs (Arctic).

## Difficulty

Settings → *Difficulty*: presets **Easy / Normal / Hard / Nightmare** or
**Custom**. Every parameter is editable: enemy HP, damage, speed, spawn rate,
on-screen cap, flagship HP, elite/event intensity, ranged enemies on/off, run
length (or endless), XP gain, player HP, extra lives, drop rate, Fleet Tech
bonuses on/off, co-op revive time, co-op enemy scaling and card-pick timer.
A reward multiplier (×0.25–×4) shows how many Tech Points the ruleset earns.
In co-op the host's difficulty applies.

## Project layout

```
src/sim/            host-authoritative simulation (no Phaser): sim, combat, director, content tables
src/net/room.ts     PeerJS rooms: lobby, chat, ready-up, reliable + unreliable channels
src/net/session.ts  solo / host / client session (fixed-step sim, snapshots, interpolation)
src/net/snapshot.ts render view + binary snapshot codec
src/game/           difficulty presets, save, strings (en + zh), audio, ships, tech, stages
src/scenes/         Boot, Menu, Start (solo), Lobby, Settings, Tech, Game + render/HUD helpers
tools/              fetch_chibis.py, sim-smoke.ts, net-smoke.ts (+ fake PeerJS transport)
```

## License

Source code is MIT (see [LICENSE](LICENSE)). Game assets are not covered by that
license and are not distributed here.
