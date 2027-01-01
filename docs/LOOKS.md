# Looks

The game can look and sound in more than one way. A look is a folder in `web/src/looks/`. It draws the board, makes the sounds, paints the
pictures of the gems and styles the page. Rules, saves, scores, controls and words are the same in all of them. Only the chosen look is loaded.

The player chooses on the start screen or in the settings. That loads the page anew. The first in `LOOKS` is the default, Jeweller. `?look=nexus` goes
before the setting for one visit. From the settings the run goes on at once; a wave starts over, so it asks first (`changeLook` in `screens.ts`, `handOver` in `saved.ts`).

## What a look brings

`web/src/look.ts` is the whole contract, with a comment on each part. `open(stage)` gets the canvas, the simulation (to read only) and the
view, and answers a `Look`:

| Part | What it is |
|---|---|
| `framing` | field of view and tilt of the camera, and how much of the window the look's page covers |
| `picture` | draws a frame; told when the board, the route or the coverage change |
| `moments` | what happens, one call each ("this gem fired", "a boss died"), for picture and sound together |
| `sound` | makes the desk that all sound goes through: page sounds, music by mood, volumes |
| `icon`, `rockIcon` | gem pictures for the page, as markup with the class `icon` |
| `flash` | seconds from a combine to its flash, which words and falling rocks wait for |
| `dress` | optional: adds elements to cards, panel, recipes and dialogs that CSS alone can't |

What is pointed at, selected, planned or considered isn't an event. It is plain state in `View` (`web/src/view.ts`), and the look reads it in
each `draw`: `target`, `selected`, `ranges`, `plan`, `aura`, `ghost`, `filling`, `highlight`, `spotlight`, `dooms`, `prey()`. The board is `view.pieces`
and `view.slates`, creatures and shots are in `sim`. What the next gem is, a look never shows: `filling` is only the rock that it goes on. While `moments` are called the board is still the one from before, so gems that go into something can be shown
going.

The page is `web/index.html` and what the modules make, with ids and classes that stay. `web/src/style.css` holds only what every look needs;
the rest is the look's stylesheet. The body has `data-look`, elements about one kind have `data-kind`, and `--tint` is the colour of the gem.

## Rules

- A look imports from its own folder, three.js, and these: `audio`, `content`, `dom`, `look`, `places`, `sim`, `slates`, `view`. Common
  code never imports from a look. `mise run web:check` checks both. `game.ts` waits for the look, so a look that imported it, even through
  another module, would leave the page loading for ever.
- Every look so far draws with `WebGLRenderer` of `three`. `three/webgpu` shares its core, so `view.camera` would fit that too.
- Honour the settings: `Settings` for shake, sparks, damage numbers and coins; `mute` and `volume` on the desk; and
  `prefers-reduced-motion`. Effects go through `heard` in `audio.ts`, which holds them back until the browser allows sound.
- Players plan the maze on the ground, so three things are always in it, with the route off too: the **lanes**, which are the straight walk from
  stop to stop (`walk` in `places.ts`), one tile wide, with tiles that can be counted and crossings that read; each **waystone as a T** on just the
  cells it blocks (2 in `view.terrain`), its stem towards the next stop; and rocks that differ from the ground in colour and brightness. The route stays plainly
  different from the lanes. `web:play lanes` compares the brightness of those tiles with the ground beside them.
- Get everything ready in `warm()`: shaders, textures, icons. The page appears after it.
- Draw at any time without events: tests and saves put boards there at once. `reset()` forgets the last run.
- `view.aim(shake)` moves the camera for a shake; call it at the start of `draw`. It is reset before each frame.
- In CSS: what the pointer is on must not move when text beside it changes (`#dev-tool`, `#tag`). `.float` and `.lucky b` need an
  animation, whose end removes them. `#settings` lies over `#dev`, which lies over the dialogs. `--dock` is the width of the dev panel.
  `framing.insets` and the widths in the stylesheet belong together.
- A look styles `#tip`, which shows the `title` of what the pointer is on, like its `#card`, with a `kbd` in it for the key. `tip.ts` takes the
  attribute off meanwhile, so never select by `[title]`, and what has one must take the pointer.
- Fonts and textures come through imports in the look's folder, so they load with it. List them in `docs/CREDITS.md`.

## Writing one

1. Start from the contract in `look.ts`, with Jeweller's folder as the example to copy from. Give it an entry in `LOOKS` in `look.ts`, only for `import.meta.env.DEV` until it is done.
2. Play with `mise run dev` and `?look=<id>`. The dev mode's scenarios (backtick) show every situation.
3. `LOOK=<id> mise run web:play` plays the scenarios, without `LOOK` with Jeweller. Pictures go to `build/shots/<id>/`.
   Some read what the look draws: `picture.numbers` with `shown` and `clock`, `picture.signs` (`readSigns` in `web/page.mjs`) and `picture.outline` round new gems,
   as Jeweller and Nexus have them. Every look has to pass them all, also those for small windows.
4. `LOOK=<id> mise run web:frames` times it, if its picture has a WebGL `renderer`. The budget is in [DESIGN.md](DESIGN.md).

In the console `gemtd.picture` is the look's own picture and `gemtd.view` the common state. `mise run web:sound` tests Jeweller's sounds
and the common part of sound; `LOOK=nexus` before it those of Nexus. Other looks need an entry in `LOOKS` in `web/sound.mjs`.
