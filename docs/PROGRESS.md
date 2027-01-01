# Progress

**Milestone 1 is done:** a playable grey-box with invented content, since replaced.

**Milestone 2, the real Gem TD content, is done:** playable from the start screen to the scored finale. `dist/` has it.

In `sim/`:

| File | Holds |
|---|---|
| `content.blood` | board, chances, economy, armour table, difficulties, modes, 51 waves |
| `kinds.blood` | all 92 towers and slates as rows of columns, and their recipes |
| `game.blood` | state, events, placing, rocks, starting waves |
| `craft.blood` | keep, combine, downgrade, specials, upgrades |
| `targeting.blood` | priorities, holding a target, focus |
| `combat.blood` | attacks, shots, damage, effects, auras, levels |
| `resume.blood` | going on with a run that the page kept |
| `tick.blood` | spawning, walking, leaks, end of a wave, score |
| `stress.blood` | a full board, only for `mise run bench` |

- The numbers and rules are the original map's, read from the user's copy. [CONTENT.md](CONTENT.md) lists where ours differs.
- `mise run balance`, 60 runs in the spiral maze: the bot finishes 23% on Easy and 8% on Normal, and nothing in its own
  maze. Untuned on purpose; the user judges by playing.
- `mise run bench`: with 150 towers, 500 creatures and 1000 shots a tick takes 0.08 ms (p99 0.9 ms); working out
  the route takes 0.6 ms (p99 0.7 ms).

In `web/src/`:

| File | Holds |
|---|---|
| `sim.ts` | the wasm interface, its only caller |
| `game.ts` | the run being played, and the one way commands go to the simulation |
| `saved.ts` | the run that the browser keeps by itself |
| `content.ts` | names, colours and words for every number the simulation uses |
| `actions.ts`, `keys.ts` | what a gem can become, and what Space and Q W E R do; the one table of keys, also for the Controls in the settings |
| `card.ts` | the card by the pointer: what a gem, or what a button makes, is part of |
| `tip.ts` | shows every `title` on a card of the game instead of the browser's own |
| `input.ts`, `hover.ts`, `selection.ts` | mouse, fingers and keys; previews; selection and control groups |
| `hud.ts`, `panel.ts`, `recipes.ts`, `screens.ts` | header and left column; selected gems; recipe book; start, restart and end |
| `history.ts` | finished runs kept in the browser, their list and read-only board inspection |
| `events.ts`, `fusion.ts`, `crits.ts`, `report.ts` | reading events into words and moments for the look; which gems go into what; how big a crit is; leaks and best gems |
| `route.ts`, `coverage.ts`, `preview.ts`, `auras.ts`, `fill.ts`, `slates.ts` | what is to be marked on the board; where the slates lie |
| `guide.ts`, `mazes.ts` | beginner maze guide overlay (Spiral and Zigzag templates, half-tile snapping) |
| `view.ts` | camera, picking, and all that is pointed at or marked, as plain state |
| `look.ts` | what a look has to bring, and which there are: [LOOKS.md](LOOKS.md) |
| `audio.ts`, `audio-mood.ts`, `settings.ts` | when sound is allowed, volumes, the music's mood; shake, quality and the choice of the look |
| `main.ts`, `app.ts` | the entry that starts the look loading; the page and its frame loop |

In `web/src/looks/jeweller/`, and much the same in `nexus/`:

| File | Holds |
|---|---|
| `index.ts`, `framing.ts`, `dress.ts` | puts it together; camera and times; what is added to the page |
| `picture.ts`, `towers.ts`, `stones.ts`, `slates.ts`, `creatures.ts`, `combat.ts`, `board.ts`, `ribbon.ts`, `fx.ts` | drawing, all instanced. In Nexus `gems.ts` (basic gems), `crystals.ts` (specials), `beasts.ts`, `energy.ts` |
| `signs.ts`, `numbers.ts` | rings, brackets and what marks effects on creatures; damage of critical hits and gold |
| `outline.ts` | the glowing outline of the new gems: a mask of those alone, and a quad for each that turns it into a line and a glow. Only drawn in a draft |
| `kit.ts`, `light.ts`, `icons.ts` | the models, light and grading, pictures for the page. In Nexus `stock.ts`, `engine.ts` |
| `feel.ts`, `hear.ts` | what sight and which sound each event has |
| `sound.ts`, `audio-*.ts` | effects, the live score, the mix |
| `*.css` | the page |

- `mise run web:play [scenario]` plays each feature with real input and checks it in the simulation, in four to five minutes for a look.
- `mise run web:frames` times it at the stress load in 2560x1440.

**Milestone 3, look, sound and feel, is done.** See [ASSETS.md](ASSETS.md).

**Dev mode is done:** scenarios, saves, free placement and run settings, on the live build too (backtick, the settings or `?dev`). See
`sim/dev.blood` and INTERFACE.md. Its scenarios stand in the spiral maze (`mise run scenarios`), all on Normal but the last boss, on Hard. A state copied as text opens anywhere, so use
it for bug reports.

**Choosing gems is done:** Shift-choosing what is combined, marks for what an action uses, control groups with Shift+number,
and the buffs of a gem in its panel (`sim/choice.blood`, `sim/buffs.blood`; `actions.ts`, `preview.ts`, `auras.ts`,
`groups.ts`).

**The Stone of God is done:** five Perfects of five types (the user's recipe) or the original's four alike in one draw. The
dev scenario "Stone of God" is one gem away from it. Emerald, Sapphire and Gold pass their attacks on as in the original.

**Lucky Chance is done:** three levels after the best chances, and a type picked before a draft (`sim/luck_tests.blood`, `luck.ts`).
Not in the bot, so its effect on balance is unmeasured.

**Slates are done:** an option on the start screen, off by default, with scores of their own (`sim/slates.blood`,
`web/src/slates.ts`). Balance not measured since the original's numbers came in.

**Rocks in groups are done:** selected and grouped in every phase; Space puts the next gem of the draft on the next one (`fill.ts`).

**The page says less and has left-hand keys:** the column is about the round, the panel about the selection; Space is the one gold button. No dimming in a draft.

**What a gem is shows only once it is placed:** `state.hand` holds all five, and the page keeps quiet about the rest (`hud.ts`, `reveal.ts`).
`web:play hidden` and its two neighbours deal different hands and compare the whole page (`play-hidden.mjs`).

**Better chances in the draft are done:** they improve the gems still to be placed, and buy themselves after each wave while autocast
is on (`sim/chances_tests.blood`); what the next level changes is on a card (`chances.ts`). Specials can be made from standing gems while drafting too.

**Critical hits are done:** a number, sight and sound by size (`crits.ts`, `numbers.ts`). The number stands
over the gem that dealt it, which the Crit event names.

**Gold that comes in is shown:** a small coin and "+3" where a creature dies, kills close together as one sum (`numbers.ts`), with a
setting of its own. Bosses pay nothing, so they show nothing.

**Effects on creatures are told by shape and place, not by colour alone** (`signs.ts`): each has a sign of its own.
`mise run web:play effects` draws them all side by side.

**Continue is done:** the browser keeps the run after every change between waves (`saved.ts`), and the start screen offers to go on
with it, exactly as it would have gone and as a real run (`sim/resume.blood`). An interrupted wave starts over.
`mise run web:play continueDraft` and the others in `play-continue.mjs`.

**The results screen is done:** damage ranked for the finale and the run, gold and records (`sim/stats.blood`, `results.ts`).
Aura gems get no credit there for what they add to others.

**History of finished runs is done:** the newest 30 finished runs plus each difficulty's best score are kept in the browser (`history.ts`), and opening one rebuilds its final board on a separate handle with its results screen on top without touching a kept or in-progress run (`play-history.mjs`).

**Maze guide is done:** Spiral and Zigzag templates encapsulating waystones 1, 3 and 5 (`scripts/mazes.mjs`, `web/src/mazes.ts`, `web/src/guide.ts`), drawn as a look-independent ground overlay with the next five spots numbered 1 to 5, half-tile snapping while placing, key G and header/settings toggle, first-run start-screen offer, and hidden during waves and history viewing (`play-guide.mjs`). In 60-seed `mise run balance` runs the bot finishes 98% (Easy) / 95% (Normal) in Spiral and 100% / 93% in Zigzag, versus 25% / 8% in the old spiral.

**Looks are swappable** ([LOOKS.md](LOOKS.md)), chosen on the start screen, in the settings or with `?look=`: Jeweller (the default, which the user liked
best) and Nexus. The first look, Classic, is on the branch `look-classic`; the prototypes, with the unused Storybook, are on `look-prototypes`.
`LOOK=<id> mise run web:play` plays one, `node play-<id>.mjs` in `web/` takes the pictures of Jeweller and Nexus. Both hold 60 frames a second at 1600x900
in real waves. At the stress load in 1440p Jeweller doesn't, and Nexus barely. The middle of a big fight is busy in both, and the Endless One is hard to
find deep in a maze.

**The basic gems of Nexus are carved figures**, 48 of them: fire, frost, growth, moon, dragon, sea, arms and sun, each richer with the quality
([ASSETS.md](ASSETS.md)). They add 5 MB to the look, 17 MB in all. Earlier trials are on `look-nexus-forms`. Specials are still raw crystals.

**The ground shows the plan:** lanes from stop to stop, waystones as whole Ts and tiles that can be counted, in both looks; in Nexus blue-black rocks on
warmer, lighter ground (`play-lanes.mjs`).

**Next, milestone 4:** Swarm and Time modes, whose exact rules are in CONTENT.md. Waits for the user's "go".

**Later:** replays from seed and commands.

**Open:** the coverage view only knows ground creatures. Shots carry no origin, so the page guesses it and lobbed shots
fly flat at 8x. The recipe book and the panel for several gems cover the board's right edge. Nobody but the user can
judge the music by ear.
