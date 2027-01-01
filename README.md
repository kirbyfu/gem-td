# Gem TD

An experimental browser remake of the StarCraft II custom map Gem TD, with the game rules written in
[Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly.

**[Play it in the browser](https://gem-td-hnd.pages.dev)**

## Screenshots

![Wave 41 in a spiral maze: jewels in gold settings against a column of beetles, with a critical hit, slow and fire](docs/screenshots/board.webp)

## Running it

```sh
mise trust && mise install   # once
mise run dev                 # play on http://localhost:5173 (add ?seed=7&difficulty=1 to skip the start screen, &slates for slates)
mise run web:publish         # build it and put it on Cloudflare Pages (mise run web:login once)
```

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
