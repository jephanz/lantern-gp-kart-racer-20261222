# lantern-gp-kart-racer-20261222

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/jephanz/lantern-gp-kart-racer-20261222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/jephanz/lantern-gp-kart-racer-20261222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**LANTERN GP — 4 Tracks, 8 Racers, 12 Items, 1 Monsoon Cup.** Raka, a Jakarta
night courier, races a lantern-lit kart against seven named rivals for the
Monsoon Cup across a flooded canal, a volcanic slope, a rainforest canopy
bridge, and a sunset reef pier. Pseudo-3D canvas road renderer, drift boost,
slipstream, shortcuts, hazards, procedural WebAudio, no external assets.

Bounty: https://make.fun/bounty/best-kart-racer-game-20261222-1600

## Run it

```sh
node serve.ts
# open http://localhost:8080 — the countdown on track 1 starts immediately
```

Hand-in (copies `game/` + `screenshots/` to the output dir and writes the dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

- **Steer** WASD / arrow keys, **Shift** drift (hold through a bend, release for a tiered boost), **Space** use item.
- **P** pause, **Esc** mode menu, **M** mute, **R** respawn. Touch buttons appear on small/coarse screens.
- Hold gas in the last beat of the countdown for a mini-turbo start; hold it too long and you wheelspin.
- Draft a rival to charge a slipstream boost; collect coins for a small top-speed bonus.

## The 4 tracks

1. **Kanal Monsoon Jakarta** — rain, slippery puddles, a narrow bridge over the canal.
2. **Lereng Bromo** — ash fog, hairpins, and a crater-rim shortcut lane.
3. **Kanopi Kalimantan** — wooden bridge over the river, a liana shortcut, rotten planks.
4. **Karang Raja Ampat** — sunset pier, waves periodically sweeping the reef track.

## The 8 racers

Raka (you, night courier), Mira the mechanic (drifter), Bimo the satay seller
(item spammer), Sinta the archivist (steady), Kapten Wren (aggressive), Dara
the weather shaman (item spammer), Joko the legendary ojek rider (aggressive),
and Putri Komodo (drifter) — each with distinct speed/accel/handling and AI style.

## The 12 items

🌶 Turbo Cabai, 🛡 Perisai Batik, 🍌 Pisang Licin, 🧨 Petasan, 🧲 Magnet Koin,
☂ Payung Anti-Hujan, 🏮 Roket Lampion, 🛢 Oli Bekas, ⭐ Bintang Kebal,
🔀 Tukar Posisi, 🌧 Hujan Lokal, 📯 Klakson Shockwave — all from lantern item
boxes, weighted by race position so comebacks stay alive.

## Modes

- **Grand Prix** — all 4 tracks in order, cup points 15-12-10-8-6-4-2-1, podium and final table.
- **Single Race** — pick any track, 3 laps against the seven rivals.
- **Time Trial** — solo laps against a ghost of your best lap, saved in localStorage.

---

<sub>Entered on [make.fun](https://make.fun/?ref=nc97zkkt&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
