# Progress

**Milestone 1 is done:** a playable grey-box with invented content. The build in `dist/` still has it.

**Milestone 2, the real Gem TD content: the rules are done, the host is not.** `web/` still speaks the old
interface and won't work with the current `build/sim.wasm` until it follows [INTERFACE.md](INTERFACE.md).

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

**Next, in `web/`:** the new interface, names and looks for 79 kinds and 8 creatures, recipe view, specials and
upgrades, priorities and focus, control groups, coverage view, leak report, difficulty choice, finale and score.

**Later:** Swarm and Time modes, slates, replays from seed and commands, SC2's real numbers.

**Open:** `gem.glb` has not been loaded in three.js. The render budget is not measured at the stress load yet
(milestone 3).
