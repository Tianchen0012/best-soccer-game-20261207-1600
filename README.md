# Striker's Green

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Tianchen0012/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Tianchen0012/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A top-down 2D soccer game: two minutes of 5-a-side Harbour Cup football,
Azure Coast against Ember Rovers, from the kick-off countdown to the full-time
whistle.

## The match

You drive the blue shirts of **Azure Coast** against the red of **Ember
Rovers**. Both sides play 5-a-side — a keeper, two defenders, a midfielder
and a forward — on a striped pitch in front of a jumping crowd. The boards
keep the ball in play, so there are no throw-ins: win it back, shape a move,
and shoot before the Rovers' press gets to you.

Your controlled player switches automatically: you always drive the carrier
when Azure have the ball, and the nearest blue shirt when they don't. Sprint
too much and your legs go — stamina drains on the run and comes back at rest,
so a tired striker cannot chase everything. The Rovers press the carrier,
cover their goal and pick a pass when closed down; their keeper holds the
line and only comes out for a close loose ball.

## How to play

Serve `game/` with any static server (for example `node serve.ts` from the
repo root) and open `game/index.html` in desktop Chrome. No network
requests, no external assets, no build step.

- **WASD / ↑ ← ↓ →** — move
- **SHIFT** — sprint (drains stamina)
- **SPACE tap** — pass to the best teammate in your aim
- **SPACE hold, release** — charged shot at the goal
- **Click** — shoot at the pointer
- **Q** — switch to another blue shirt
- **ENTER / SPACE** — kick off
- **P / ESC** — pause
- **R** — play again after full time
- **M** — mute

The HUD shows the scoreboard, the match clock, your sprint stamina and the
shot-charge meter. A goal brings the crowd to its feet; the result screen
shows the score, shots and possession.

## Files

- `game/src/config.js` — tuning, pitch, teams, colours
- `game/src/random.js` — seeded random for repeatable matches
- `game/src/input.js` — keyboard and mouse
- `game/src/world.js` — the match: players, ball, clock, goals, full time
- `game/src/ai.js` — the other nine players: pressing, support, keepers
- `game/src/render.js` — all drawing: stands, pitch, players, HUD, menus
- `game/src/audio.js` — synthesised whistle, kicks and crowd, no audio files
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — boot, the game loop, screens
