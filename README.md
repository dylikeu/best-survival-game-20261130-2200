[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/dylikeu/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/dylikeu/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# EMBERFALL — Last Lightkeeper

A complete original survival game in pure canvas 2D + WebAudio. No libraries,
no network, no build step — static files under `game/`.

You are the keeper of the last ember-light on a drifting ash-island. Gather by
day, build by dusk, banish the shades by night. Survive **5 nights** to
rekindle the dawn, then keep playing in free-play mode.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| E (hold) | Gather the nearest resource node |
| Space / click | Lantern swing — banish shades |
| B or 1–6 | Build menu / pick a building |
| F | Eat a berry (cooked near a fire pit: +35 hunger) |
| U | Upgrade — stone/iron axe near a workbench, bonfire near a fire pit |
| Tab | Dawn report / stats panel |
| Esc / P | Pause |
| M | Mute |
| R | Restart |
| Enter | Start / continue |

Mouse: click build-menu slots and hotbar, click the world to place a building
(ghost preview shows green when you can afford it, red when you cannot).

## Systems

- **Day / night cycle** — 75 s day, 60 s night, with dusk warning and dawn
  banners, a sun/moon dial and a 24 h clock. Night brings darkness with a
  real light radius around you, your fire and your torches, plus cold drain
  unless you stay near the light.
- **Health + hunger (+ warmth at night)** — all shown as bars with numbers.
  Hunger drains over time; eat berries, or cook them near a fire.
- **6 gatherables** — wood, stone, berries, herbs, iron, ember shards — each
  with its own node sprite, scattered by a seeded RNG. Nodes rest after a few
  gathers and regrow.
- **6 buildables** — fire pit, wooden wall, spike trap, storage chest,
  workbench, torch — each with a resource cost, ghost preview and validity
  check. Walls block shades, spikes hurt them, chests raise your carry cap.
- **10 quests** — a checklist with checkmarks and a toast + score per quest.
- **Threat** — shades spawn at night and escalate every night (night 1: 2,
  night 2: 4, night 3+: 6 + a fast howler). They chase you or your fire, burn
  away at dawn, and fall to lantern swings, spike traps and walls.
- **Upgrades** — stone axe (gather ×2) and iron axe (gather ×3) at the
  workbench; fire pit upgrades to a bonfire with a much bigger light radius.
- **Score, medals, win / lose** — First Night, Hoarder, Builder, Shadebane
  medals; survive 5 nights for the "Dawn Rekindled" victory screen, then
  endless free play. Health at 0 is game over, with stats and a restart key.
- **Sound** — WebAudio synth only: chops, pickups, hammer, shade hiss, fire
  crackle, day chimes, quest fanfares. M to mute.

## Files

- `game/index.html` + `game/src/*.js` — the game (`main`, `world`, `render`,
  `input`, `audio`, `config`, `random`, `shots`).
- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to
  `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`.
- `serve.ts` — tiny static server for local play.
- `shots.json` — the four screenshot scenes (`?shot=day|night|build|dawn&seed=1`).

## License

MIT — see `LICENSE`.
