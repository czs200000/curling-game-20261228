# Aurora Sheet — Midnight Curling Club

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/czs200000/curling-game-20261228/rank.svg)](https://make.fun/bounty/best-curling-game-20261228)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/czs200000/curling-game-20261228/reward.svg)](https://make.fun/bounty/best-curling-game-20261228)

A complete curling game under the northern lights: the Ember Foxes (you)
against the Glacier Owls (an AI skip), eight ends, eight stones a side,
on a top-down sheet with the house, guards, takeouts and a hammer that
passes to the team that did not score.

Competition: https://make.fun/bounty/best-curling-game-20261228
(also listed at https://make.fun/c/best-curling-game-20261228-2125)

## How to play

Open `game/index.html` in a desktop browser — it plays fully offline,
no build step, no network requests.

- **Mouse** aims the broom; the dotted line is the stone's real
  predicted path, curl included.
- **Wheel or W/S** sets the weight: guard, draw, hit & roll, takeout.
- **Q/E** chooses in-turn or out-turn curl.
- **Click or SPACE** delivers. Keep holding to **sweep**: sweeping
  makes the stone run farther and straighter, and leaves a polished
  brush trail in the ice. Sweeping energy is limited per stone.
- **F** fast-forward, **M** mute.

## The curling

- Only one team scores an end: a point for every stone in the house
  closer to the button than the opponent's best.
- The **hammer** (last stone) passes to the team that did not score;
  a blank end keeps it — blanking is a tactic.
- The **free guard zone** protects guards for the first four stones;
  remove one early and it is restored, your stone removed.
- A delivery that stops short of the **hog line** without touching
  anything is hogged and removed.
- Stones curl harder as they slow, collide with real granite physics,
  and the AI skip reads the house: guards a lead, takes out trouble,
  freezes for a steal, draws with the hammer.

## Layout

- `game/` — the static game (canvas, ES modules, synthesized sound)
  - `game/src/config.js` — rink geometry, teams, weights
  - `game/src/physics.js` — friction, curl, sweeping, collisions
  - `game/src/scoring.js` — end scoring, hammer, free guard zone
  - `game/src/ai.js` — the Glacier Owls' skip
  - `game/src/render.js` — the midnight rink and scoreboard
  - `game/src/audio.js` — synthesized clacks, rumble and chimes
  - `game/src/main.js` — state, input, turn flow
- `screenshots/` — real renders of the game (`?shot=cover|aim|score|title`)
- `main.ts` — hands in `game/`, `screenshots/` and `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## License

MIT — see `LICENSE`.
