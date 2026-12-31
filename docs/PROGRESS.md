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
| `actions.ts` | what a gem can become, and what Space does |
| `input.ts`, `hover.ts`, `selection.ts` | mouse, fingers and keys; previews; selection and control groups |
| `hud.ts`, `panel.ts`, `recipes.ts`, `screens.ts` | header and left column; selected gems; recipe book; start, restart and end |
| `events.ts`, `fusion.ts`, `crits.ts`, `report.ts` | reading events into words and moments for the look; which gems go into what; how big a crit is; leaks and best gems |
| `route.ts`, `coverage.ts`, `preview.ts`, `auras.ts`, `fill.ts`, `slates.ts` | what is to be marked on the board; where the slates lie |
| `view.ts` | camera, picking, and all that is pointed at or marked, as plain state |
| `look.ts` | what a look has to bring, and which there are: [LOOKS.md](LOOKS.md) |
| `audio.ts`, `audio-mood.ts`, `settings.ts` | when sound is allowed, volumes, the music's mood; shake, quality and the choice of the look |
| `main.ts`, `app.ts` | the entry that starts the look loading; the page and its frame loop |

In `web/src/looks/classic/`, the first look:

| File | Holds |
|---|---|
| `index.ts`, `stage.ts` | puts it together; what its parts share |
| `picture.ts`, `towers.ts`, `slates.ts`, `creatures.ts`, `afflictions.ts`, `shots.ts`, `marks.ts`, `links.ts`, `board.ts`, `ribbon.ts`, `effects.ts` | drawing, all instanced |
| `models.ts`, `materials.ts`, `light.ts`, `post.ts`, `icons.ts` | the Blender models, gem shading, light on the board, bloom and grading, pictures for the page |
| `moments.ts`, `feel.ts`, `crits.ts`, `numbers.ts`, `coins.ts` | which sound and what sight each event has |
| `sound.ts`, `audio-*.ts` | effects, the live score, the mix |
| `*.css` | the page |

`looks/plain/` is a stub for development: boxes and circles, to show that `look.ts` is all a look needs.

- `mise run web:play [scenario]` plays each feature with real input and checks it in the simulation, in about 10 s.
- `mise run web:frames`: at the stress load in 2560x1440, sound on, script and GPU together take 13 ms (p99 about 17 ms, over the aim of 16) at
  the default quality, which draws at most 2304x1296 pixels. It holds 60 frames a second on the laptop.

**Milestone 3, look, sound and feel, is done.** See [ASSETS.md](ASSETS.md).

**Dev mode is done:** scenarios, saves, free placement and run settings, on the live build too (backtick or `?dev`). See
`sim/dev.blood` and INTERFACE.md. Its scenarios stand in the spiral maze (`mise run scenarios`), all on Normal but the last boss, on Hard. A state copied as text opens anywhere, so use
it for bug reports.

**Choosing gems is done:** Shift-choosing what is combined, marks for what an action uses, control groups with Shift+number,
and the buffs of a gem in its panel (`sim/choice.blood`, `sim/buffs.blood`; `actions.ts`, `preview.ts`, `links.ts`, `auras.ts`,
`groups.ts`).

**The Stone of God is done:** five Perfects of five types (the user's recipe) or the original's four alike in one draw. The
dev scenario "Stone of God" is one gem away from it. Emerald, Sapphire and Gold pass their attacks on as in the original.

**Lucky Chance is done:** three levels after the best chances, and a type picked before a draft (`sim/luck_tests.blood`, `luck.ts`).
Not in the bot, so its effect on balance is unmeasured.

**Slates are done:** an option on the start screen, off by default, with scores of their own (`sim/slates.blood`,
`web/src/slates.ts`). Balance not measured since the original's numbers came in.

**Rocks in groups are done:** selected and grouped in every phase; G puts the next gem of the draft on the next one (`fill.ts`).

**Critical hits are done:** a number, cut, knock and sound by size (`crits.ts`, `numbers.ts`). The number stands
over the gem that dealt it, which the Crit event names.

**Gold that comes in is shown:** a small coin and "+3" where a creature dies, kills close together as one sum (`coins.ts`), with a
setting of its own. Bosses pay nothing, so they show nothing.

**Effects on creatures are told by shape and place, not by colour alone** (`afflictions.ts`, body in `materials.ts`): snowflake,
bubbles and spots, flames, stars, burst ring and cracks, wind, a ring that closes in. The beads stay as the legend.
`mise run web:play effects` draws them all side by side.

**Continue is done:** the browser keeps the run after every change between waves (`saved.ts`), and the start screen offers to go on
with it, exactly as it would have gone and as a real run (`sim/resume.blood`). An interrupted wave starts over.
`mise run web:play continueDraft` and the others in `play-continue.mjs`.

**The results screen is done:** damage ranked for the finale and the run, gold and records (`sim/stats.blood`, `results.ts`).
Aura gems get no credit there for what they add to others.

**Looks are swappable** ([LOOKS.md](LOOKS.md)), chosen on the start screen, in the settings or with `?look=`: Jeweller (the default, which the user liked
best), Nexus and Classic. The prototypes, with the unused Storybook, are on the branch `look-prototypes`.
`LOOK=<id> mise run web:play` plays one, `node play-<id>.mjs` in `web/` takes the pictures of Jeweller and Nexus. Both hold 60 frames a second at 1600x900
in real waves. At the stress load in 1440p Jeweller doesn't, and Nexus barely. The middle of a big fight is busy in both, and the Endless One is hard to
find deep in a maze.

**Nexus needs better qualities:** the six of a type look too much alike, Flawed and Normal above all, and are told by counting dots. The user wants each quality
to be known by its model: another form, not the same one bigger or with more dots.

**Next, milestone 4:** Swarm and Time modes, whose exact rules are in CONTENT.md. Waits for the user's "go".

**Later:** replays from seed and commands.

**Open:** the coverage view only knows ground creatures. Shots carry no origin, so the page guesses it and lobbed shots
fly flat at 8x. The recipe book and the panel for several gems cover the board's right edge. Nobody but the user can
judge the music by ear.
