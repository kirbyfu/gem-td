# Progress

**Milestone 1 is done:** a playable grey-box with invented content, since replaced.

**Milestone 2, the real Gem TD content, is done:** playable from the start screen to the scored finale. `dist/` has it.

In `sim/`:

| File | Holds |
|---|---|
| `content.blood` | board, chances, economy, armour table, difficulties, modes, 51 waves |
| `kinds.blood` | all 79 towers as rows of columns, and the 13 recipes |
| `game.blood` | state, events, placing, rocks, starting waves |
| `craft.blood` | keep, combine, downgrade, specials, upgrades |
| `targeting.blood` | priorities, holding a target, focus |
| `combat.blood` | attacks, shots, damage, effects, auras, levels |
| `tick.blood` | spawning, walking, leaks, end of a wave, score |
| `stress.blood` | a full board, only for `mise run bench` |

- Numbers marked `// ?` in the two tables are our own. [CONTENT.md](CONTENT.md) lists what is simplified.
- `mise run balance [runs] [difficulty]`, 60 runs: the bot finishes 65% on Easy, 33% on Normal, 7% on Hard and 2% on
  Extreme. Fliers and the two bosses take most lives. It ends with about 2,000 gold that it can't use.
- `mise run bench`: with 150 towers, 500 creatures and 1000 shots a tick takes 0.08 ms (p99 0.5 ms); working out
  the route takes 0.6 ms (p99 0.7 ms).

In `web/src/`:

| File | Holds |
|---|---|
| `sim.ts` | the wasm interface, its only caller |
| `game.ts` | the run being played, and the one way commands go to the simulation |
| `content.ts` | names, colours and words for every number the simulation uses |
| `actions.ts` | what a gem can become, and what Space does |
| `input.ts`, `hover.ts`, `selection.ts` | mouse, fingers and keys; previews; selection and control groups |
| `hud.ts`, `panel.ts`, `recipes.ts`, `screens.ts` | header and left column; selected gems; recipe book; start, restart and end |
| `events.ts`, `report.ts`, `coverage.ts` | sound and motion for events; leaks and best gems; the tinted route |
| `view.ts`, `board.ts`, `shapes.ts`, `effects.ts`, `ribbon.ts`, `batch.ts` | drawing, all instanced |

- `mise run web:play [scenario]` plays each feature with real input and checks it in the simulation, in about 10 s.
- `mise run web:frames`: at the stress load in 2560x1440 script and GPU together take 10 ms (p99 12 ms), so it holds
  60 frames a second on the laptop.
- Shapes and sounds are placeholders until milestone 3.

**Later:** milestone 3 (models, sound design), Swarm and Time modes, slates, replays from seed and commands, SC2's real
numbers.

**Open:** `gem.glb` has not been loaded in three.js. The coverage view only knows ground creatures.
