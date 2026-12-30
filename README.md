# Gem TD

A browser remake of the StarCraft II custom map Gem TD: draw five gems, keep one, build a maze from the rest and
combine gems into special towers. The code, art and sound are ours or CC0. Simulation in
[Blood](https://github.com/anomalyco/blood), compiled to WebAssembly.

```sh
mise trust && mise install   # once
mise run dev                 # play on http://localhost:5173 (add ?seed=7&difficulty=1 to skip the start screen, &slates for slates)
```

| Task | What it does |
|---|---|
| `mise run sim:test`, `sim:check` | Blood tests, types and lint |
| `mise run smoke` | plays a whole game through the wasm, twice, and compares the runs; then runs that are continued many times with the same ones left alone |
| `mise run balance` | plays a simple bot over many seeds; `balance 300 1 slates` on Normal with slates, `balance 60 1 spiral` in the scenarios' maze |
| `mise run scenarios` | writes the dev mode's scenarios again; run it when rules or kinds change |
| `mise run web:check`, `web:build` | types; production build in `dist/` |
| `mise run web:play` | with `dev` running: plays every feature with real input in headless Chromium, screenshots in `build/shots`; takes names of scenarios |
| `mise run web:frames` | with `dev` running and nothing else: frame times at the design's limits |
| `mise run web:sound` | checks that sound comes out: real input in headless Chromium, measured levels |

## Controls

| Input | Does |
|---|---|
| click | places a gem in the draft, otherwise selects |
| Space | what the big button says: combine, keep, start the wave. The board marks the gems it would take |
| Esc, Space at the end of a run | hides the results to look at the board, shows them again |
| K, C, D, F, L, E | keep, combine, downgrade, make the special, make the slate, upgrade |
| M | takes up the selected slate; a click lays it down, right-click or Esc leaves it |
| X, or right-click and right-drag | remove rocks, before a wave |
| drag, double-click | select a box (its gems, or its rocks if it has no gems), all of that kind |
| Ctrl-click, on a Mac also Cmd-click | selects every gem of that kind on the whole board; the panel says how many there are |
| Shift with a click, Ctrl-click, drag or double-click | add gems or rocks to the selection, take a selected one out |
| G | in the draft: puts the next gem on the next selected rock |
| click one of the selected gems | what they make will stand there |
| Shift+1..9, 1..9 | put the selected gems or rocks in a group, select it (twice: go there) |
| Ctrl+1..9 | replace a group, where the browser allows it |
| the bar under the board | the same for groups with the mouse: click, Shift-click, + Group, Edit |
| right-click a creature, S | selected gems focus on it, forget it |
| point at a stop, click it | shows the leg that leaves it and its length, pins it; again, Esc or empty ground lets go |
| T | shows or hides the route |
| hold Alt, R, U, A | coverage, recipes, better chances and then better luck, auto-start |
| P, comma and full stop | pause, slower and faster |
| arrows or middle drag, wheel, Home | move, zoom, whole board |
| backtick | dev mode |

On a touch screen: tap, drag to aim, two fingers to move and zoom. A tap on a creature focuses the selected gems, one
on a stop pins its leg. "Add" under the board makes taps and boxes add to the selection, rocks too;
the panel then has the button that puts the next gem on them.

To plan ahead, select the rocks where gems should go at any time, also during a wave, and press Shift+4. In the draft,
4 G G G G G puts the five gems there, in the order the rocks were selected. A rock that became a gem leaves its group.

## Coming back

The browser keeps the run by itself. After a reload or a closed tab the start screen offers "Continue: wave 23"; a wave that was
interrupted starts over from before it. The run counts for the best scores as before, and control groups, speed and auto-start come back
too. There is one such run: it goes when it ends, or when a gem is placed in another.

## Lucky Chance

The best chances bring it, and U then buys better luck. In each draft, before the first gem is placed, you can pay to pick one of
the eight types in the left column. Every gem you place then has a small chance to turn into a Perfect of that type, once a round. What
isn't used by the end of the draft is lost.

## Slates

A switch on the start screen adds slates, which the StarCraft II map doesn't have but the Warcraft III one does: plates in
the floor that strike what walks over them. A normal gem and the right flawed one from the same draft make a slate instead of
a gem to keep; two slates can be combined. Each can be moved once. The recipe book lists them, and best scores with and
without them are kept apart.

## Dev mode

For trying any situation without playing up to it. Open it with the backtick key, in the settings, from the start screen or
with `?dev` in the address (`?dev=spiral` opens that scenario too). It stays open between visits.

- **Scenes:** ready-made situations; your own saves, kept in this browser; the state as text, to paste into a report or open again.
  During a wave these take the state from before it.
- **Run:** any wave, gold, lives, chance level, luck level, endless lives.
- **Gems:** pick a gem, a rock or the eraser and click the board. A click on a gem replaces it, a right-click erases, and a click
  on a gem of the hand swaps it. Esc puts the tool down.
- Always there: skip the draft or win the wave, and start the round again from its draft.

A run that it has changed shows a "Dev" badge and never counts as a best score. The scenarios are in
`web/src/scenarios.json`, made by `scripts/scenarios.mjs`.

Design in [docs/DESIGN.md](docs/DESIGN.md), gems, recipes and waves in [docs/CONTENT.md](docs/CONTENT.md), state of
the work in [docs/PROGRESS.md](docs/PROGRESS.md).
