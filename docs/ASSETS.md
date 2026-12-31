# Art and audio assets

Scripts in `tools/` are the source, one folder for each look. Everything in `build/` is generated and gitignored.
Tools and tasks are in `.config/mise/conf.d/assets.toml`.

## Commands

```sh
mise trust && mise install          # once: Blender 5.3.1 (1.3 GB), uv
mise run art:jeweller               # models and pictures: build/art/jeweller (45 s)
mise run art:nexus                  # build/art/nexus (6 minutes)
mise run audio:jeweller             # build/audio-jeweller; fails on clipping, silence or a click
mise run audio:nexus                # build/audio-nexus
mise run web:sound                  # measures the game's sound in a browser
```

`dev`, `web:build` and `web:check` run the first four themselves; each is skipped while its scripts and sources are unchanged.

## Model conventions

- **Units:** 1 unit is one tile (two by two cells). Sockets are square, like the cells they block.
- **Axes:** build Z up in Blender; the game has Y up. Creatures face -y in Blender, which is +z in the game.
- **Many copies:** the game draws all copies of a model with one call and finds it by its name, so renaming breaks it.
- **Colours** come from the game, so one model serves every colour of creature.
- **Randomness:** always a seeded `random.Random`, so a script gives the same model every time.

## Iterating on models

1. Change the script, run its task, and look at it in the game with `mise run dev` running.
2. `mise run web:play gallery` shows every gem, special and creature, `moments` the big moments frame by frame. `tiers` puts all 48
   gems on the board, in order, shuffled (answers in `tiers.txt`), beside the specials and as black silhouettes: the tier has to be plain from the shape.
   `drafted` shows new gems in a full maze, `effects` every effect on every creature. Pictures go to `build/shots/<look>`.
3. Judge quality at the default distance, not only close by.

## Jeweller's picture

`mise run art:jeweller` (45 s, skipped while `tools/art/jeweller/` is unchanged) writes `build/art/jeweller/`, about 10.5 MB, loaded only with that look.

- `build.py` has the models: settings by tier and cut, specials, creatures, rocks, pieces. `kit.py` shapes, paints, bakes shade and packs; `cuts.py` has the facet
  planes of the stones; `props.py` once made `sources/` out of the downloads in [CREDITS.md](CREDITS.md). A `.pack` is gzip of quantised vertices, its `.json` says where each model lies.
- Every model comes twice. The one with `~` is for when a tile has fewer than 62 pixels, as with the whole board in view.
- Stones have no model here: `stones.ts` cuts them out of the same planes and follows the light through them in the shader.
- A moving part (leg, wing, wheel) is a number in its vertices, and `kit.ts` turns it in the vertex shader.
- The board is drawn with fewer pixels while frames take longer than 21 ms (`Light.keepUp`).
- `cd web && mise exec -- node play-jeweller.mjs [scenario]` photographs everything the look shows, to `build/shots/jeweller/`.

## Sound conventions

- **Files:** 48 kHz Ogg Vorbis, one file per group: `battle` (one channel, placed left or right by the game),
  `moments` and `music` (stereo). `clips.json` says where each sound is; the web host types clip names from it.
- **Key:** each look has one. Effects stay on five notes that fit every chord of its music. Only `leak` and the sounds of the last lives
  clash. Leave out the fifth harmonic of held sounds in a minor key: it is a major third.
- **Level:** every sound is mastered to the same loudness (-20 dB, loudest 100 ms above 200 Hz, less for `DEEP` ones; `tools/audio/dsp.py`), so gains in
  `audio-effects.ts` and `audio-music.ts` compare directly. Peaks stay under -3 dB before encoding and are checked at -1 dB after decoding.
- **Critical hits** come in three sizes. The game plays only the biggest of a frame, and small ones less often the more there are.
  `web:sound` checks that each size is louder than the last and that a hail of them doesn't pile up.
- Python and numpy/scipy are pinned in the header of each `build.py` and in `build.py.lock`; after changing them run
  `mise exec -- uv lock --script` with that file. ffmpeg comes from the system.
- One sound: `mise exec -- uv run --script tools/audio/<look>/build.py look combine-chord-0` leaves its spectrogram and WAV in `build/audio-<look>/look`.

In a look's folder `audio-bank` loads the files, `audio-mix` is the desk (buses, ducking, limiter), `audio-effects` says what each event
sounds like, `audio-composer` writes the music from the run's seed, `audio-music` plays it and fades its layers. In `web/src/`, for all
looks, `audio-mood` tells it what the game is like and `audio-settings` is the volume box.

How big a critical hit is comes from `forceOf` in `web/src/crits.ts`; number, sight and sound all follow it. `mise run web:play crits`
films a small, a middle and a huge one and one that kills, at 0 to 600 ms (`crit-*.png`); `critcrowd` fills a late maze with Diamonds at 1x and 8x.

To hear changes: `cd web && LOOK=<look> mise exec -- node sound.mjs --save` leaves WAVs of every music mood and of battles in
`build/audio-<look>/look`. Name parts (`first round settings effects music`) to run only those.

## Jeweller's sound and page

- **Sounds** are recordings, not synthesis. `tools/audio/jeweller/sources/` holds the cut originals (CC0, 3.6 MB, in the repository, so a build needs no
  network), `sources.json` where they come from and their measured pitch. `sounds.py` layers, tunes and names them; `mise run audio:jeweller` masters
  them to `build/audio-jeweller` (2.9 MB) with the same levels and checks as above, and checks that loops have no jump and sounds no late start.
  A new recording: add it to `sources.json`, run `mise exec -- uv run --script tools/audio/jeweller/fetch.py`, and list it in [CREDITS.md](CREDITS.md).
- **Key:** D major. Effects stay on D E F# A B; the music leaves out C sharp and keeps G off the accents of its tune. Only `leak` and the glass of the last
  lives use A sharp. The music is a waltz at 88, B minor in a wave.
- **Room:** clips are dry. `audio-mix.ts` adds a small room to the effects, less of it the nearer the camera is, and a larger one to the music.
- `flash` in the look's `framing.ts` and `GATHER`, `SPECIAL_GATHER` in `sounds.py` are the same times: the gathering ends just before them.
- **Fonts** are cut and renamed by `mise exec -- uv run tools/page/jeweller-fonts.py`, which needs the network; the results are in the repository.

## Nexus's picture

`mise run art:nexus` (6 minutes, skipped while `tools/art/nexus/` is unchanged) writes `build/art/nexus/`, 7.4 MB, loaded only with that look.

- `cradles.py`, `creatures.py` and `world.py` describe the models as solids that melt into each other; `kit.py` turns them into a fine mesh, bakes it onto a
  coarse one and gives each vertex its joint; `pack.py` lays out the maps. The paving of the floor is drawn in `board.ts`.
- One model only: `mise exec -- blender --background --factory-startup --python tools/art/nexus/build.py -- endless`, then `uv run --locked --script tools/art/nexus/pack.py`.
- A model has to stay inside the box given to `Sculpt`, or it is cut off flat.
- Crystals have no model here: `crystals.ts` grows them, and its shader follows the light through them.
- **Quality is told by form**, one for each and the same for all types (`basic` in `crystals.ts`); type by colour and by how the crystal grows:
  Chipped a snapped stump beside its crumbs, Flawed one split in two halves that fell apart, Normal a single whole one, Flawless four round an
  open middle, Perfect a large one that floats over the root it broke from, Great a heart with a ring of shards turning round it.
  Rings of bronze belong to the specials alone. `LOOK=nexus mise run web:play tiers` measures the outlines (`web/silhouettes.mjs`).
- The simple copies (`~`) are for when a tile has fewer than 58 pixels, as with the whole board in view.
  The wells of light only hint at the type: brighter, they drown the crystal's form from there.
- `cd web && mise exec -- node play-nexus.mjs [scenario]` photographs everything the look shows, to `build/shots/nexus-3d/`.

## Nexus's sound and page

As Jeweller's, in `tools/audio/nexus/` (recordings 4.3 MB), with `mise run audio:nexus` to `build/audio-nexus` (3.1 MB) and `LOOK=nexus` for `sound.mjs`. What differs:

- **Key:** E minor. Effects stay on E G A B D; the music adds F sharp and C, and keeps C off the accents of its tune. Only `leak` and the last lives use F.
- **Music:** 4/4 at 56, a section is 69 seconds. Bowed metal has the tune. Drums rest in every fourth bar, and in the calm one phrase of four is without strings.
- **Low strings:** their fifth overtone is a major third and is filtered out, or E minor would sound major on small speakers.
- **Lows:** a blow is loud by its stone and metal; `weight` lies under it. More of it only makes the limiter press the rest down.
- **Halls:** 1.9 seconds for effects, 3.6 for music, the second built with the first note.
- **Fonts:** `mise exec -- uv run tools/page/nexus-fonts.py`.
- **Pictures of the page** in its main states and sizes: `cd web && mise exec -- node shots-nexus-page.mjs [state] --size=1600x900,390x844 --contrast`, which also lists text
  below 12 px or a contrast of 4.5.

## Gotchas

- Run Blender through mise with `--factory-startup --python-exit-code 1`. Without the second flag a
  Python error still exits 0.
- Blender ignores `PYTHONDONTWRITEBYTECODE`, so scripts set `sys.dont_write_bytecode` themselves.
- Never loop over a Python `set` of mesh elements. Its order varies between runs, and so does the model.
- `InstancedBufferGeometry.instanceCount` starts as infinite. A mesh whose count is never set fails to draw.
- Something lifted above a creature in the world is pushed aside by perspective. Lift it in view space.
- Between single frames the GPU lowers its clock, so `web:frames` shows more time than a frame needs under load.
- Changing a task in `assets.toml` makes mise run it again, which for `art:nexus` takes minutes.

## Blender MCP

Not used. Headless scripts are repeatable and reviewable, and need no open Blender window.
