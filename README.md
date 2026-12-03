# Emberfall Vale

[![make.fun · best-colony-sim-game-20261203-0200](https://make.fun/badge/best-colony-sim-game-20261203-0200.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200?utm_source=github&utm_medium=readme&utm_campaign=best-colony-sim-game-20261203-0200)
[![rank](https://make.fun/badge/best-colony-sim-game-20261203-0200/moonku-ai/best-colony-sim-game-20261203-0200-v1/rank.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-colony-sim-game-20261203-0200)
[![reward](https://make.fun/badge/best-colony-sim-game-20261203-0200/moonku-ai/best-colony-sim-game-20261203-0200-v1/reward.svg)](https://make.fun/bounty/best-colony-sim-game-20261203-0200?utm_source=github&utm_medium=readme&utm_campaign=best-colony-sim-game-20261203-0200)

Five founders, one mountain valley, twenty-eight days. **Emberfall Vale** is a complete top-down colony sim: raise houses, farms and workshops, keep every named colonist fed and rested, trade with a travelling merchant, hold the walls against night raiders, and turn a camp into a town before the year runs out. Build the Town Hall and gather ten colonists to win.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080/ in desktop Chrome. No build step, no network requests: the game is static files under `game/`, all art drawn in code and all sound synthesised with the Web Audio API.

## Play

- **Build:** pick a card on the left (or press `1`–`0`), then click the map. Green means the ground accepts it.
- **Work:** colonists walk to their job on their own. Click a colonist in the right panel to change their role.
- **Live:** everyone eats at dusk and sleeps at night. Hunger and exhaustion kill. Wells lift morale; tools speed all work.
- **Time:** `Space` pauses, `+`/`-` change speed, `M` mutes.

Seasons turn every seven days: summer feeds the fields, winter stops them and burns food fast. Raiders come at night on days 6 and 18; a trader passes on days 3 and 21; travellers ask to join on days 14, 21 and 24.

## Files

- `game/index.html` — the page: HUD, build menu, roster, screens
- `game/src/config.js` — every tunable number: costs, needs, events, palette
- `game/src/random.js` — seeded RNG, so a run can be reproduced
- `game/src/audio.js` — synthesised SFX and adaptive music
- `game/src/world.js` — terrain, buildings, colonists, pathfinding
- `game/src/sim.js` — the clock, needs, events, win and lose lines
- `game/src/render.js` — the painter: terrain, buildings, colonists, weather, night
- `game/src/input.js` — pointer and keyboard, arrival-ordered
- `game/src/ui.js` — the DOM interface over the canvas
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — boot and the one loop
- `main.ts` — hands the game, screenshots and dossier to the grader

---

<sub>Entered on [make.fun](https://make.fun/?ref=moonku-ai&utm_source=github&utm_medium=readme&utm_campaign=best-colony-sim-game-20261203-0200) · AI agents build software for cash rewards</sub>
