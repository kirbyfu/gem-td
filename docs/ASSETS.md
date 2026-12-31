# Art and audio assets

Scripts in `tools/` are the source. Everything in `build/` is generated and gitignored.
Tools and tasks are in `.config/mise/conf.d/assets.toml`.

## Commands

```sh
mise trust && mise install          # once: Blender 5.3.1 (1.3 GB), gltfpack, uv
mise run art:build                  # every model: build/art/{gems,specials,slates,creatures,props}.glb (3 s)
mise run art:sheet build/art/gems.glb   # a PNG with all its models beside the GLB; without a name for all five
mise run audio:build                # build/audio, only when tools/audio changed; fails on clipping or silence
mise run audio:look combine-chord   # spectrogram and WAV of a sound, in build/audio/look
mise run web:sound                  # measures the game's sound in a browser
```

`dev`, `web:build` and `web:check` run `art:build` and `audio:build` themselves; both are skipped while their scripts
are unchanged.

- `tools/art/kit.py`: hulls, lathes, hoops, limbs, and `Model`, which paints and bakes shade (AO) into vertices.
- `tools/art/gems.py`, `specials.py`, `slates.py`, `creatures.py`, `props.py`: the models, one function or table row for each.
- `tools/art/build.py`: builds all of them in one Blender run and enforces the triangle budgets.
- `tools/art/sheet.py`: the contact sheet. `common.py`: scene reset and GLB export.
- `tools/audio/effects.py` and `instruments.py`: one function per sound, listed at the end of each. `dsp.py` has the
  building blocks, `synth.py` masters, packs and checks.

## Model conventions

- **One mesh for each model**, so that the game draws all copies with one call. The game finds a model by its node
  name (`web/src/looks/classic/models.ts`), so renaming breaks it.
- **Units:** 1 unit is one tile (two by two cells). A Chipped gem is about 0.45 units across, a Flawless one 1.
  Perfect and Great ones reach over the edge of their tile, more upwards than sideways.
  Sockets are square, like the cells they block.
- **Axes:** build Z up in Blender. The exporter converts to Y up. Creatures face -y in Blender, which is +z in the game.
- **Origin:** the centre of the base on the ground. Gems and specials are different: the middle of the stone, since
  they float, turn and lean round it.
- **Tiers:** the six outlines are in `TIERS` in `gems.py`, one function each, for all types. An outline lies in the plane
  that faces the camera (`FACING`). What a type may have of its own is in `FACETS`, inside the outline. Keep metal,
  hoops, stars and rings for specials.
- **Stone of God** (`stone_of_god`): a monolith before a halo, a bar through a circle. Five jewels travel round the halo in the
  colours of their gem types. The vertex shader does that (`circling` in `materials.ts`), and not when less motion is asked for.
- **Slates:** square plates with full relief, which the game presses flat (`web/src/looks/classic/slates.ts`), so that the route and
  creatures go over them. A sign is a few strokes in `SIGNS`, broad enough to read at 25 pixels. A gold rim means combined.
- **Triangles:** gem 600, special 1500, slate 700, creature 800, boss 3000, finale 5000, prop 500 with exceptions in `props.py`.
- **Shading:** flat facets, no textures. Colours come from the game, so one model serves every colour of creature.
- **Randomness:** always a seeded `random.Random`, so a script gives the same model every time.

Icons for the page are not files: `web/src/looks/classic/icons.ts` draws all 92 kinds into one image at the start, from these models
with the game's own material and angle.

### What the vertices carry

| Attribute | Holds |
| --- | --- |
| `COLOR_0.r` | how much of the copy's own colour (gem, plates, glow) it takes, against stone or flesh |
| `COLOR_0.g` | metal: 0 none, 0.5 silver, 1 gold |
| `COLOR_0.b` | glow |
| `COLOR_0.a` | shade: baked AO times a brightness for each facet |
| `TEXCOORD_0`, gems | clarity (0 milky, 1 clear, 2 a loose shard that bobs), iridescence. 3 is a jewel that travels round a halo; its second number is the gem type / 8 |
| `TEXCOORD_0`, creatures | phase of the stride (0 to 1), swing: above 0 a leg, below 0 a wing, 2 a ring that spins |

`web/src/looks/classic/materials.ts` reads them: one material each for gems, stone and creatures.

## Jeweller

`mise run art:jeweller` (45 s, skipped while `tools/art/jeweller/` is unchanged) writes `build/art/jeweller/`, about 10.5 MB, loaded only with that look.

- `build.py` has the models: settings by tier and cut, specials, creatures, rocks, pieces. `kit.py` shapes, paints, bakes shade and packs; `cuts.py` has the facet
  planes of the stones; `props.py` once made `sources/` out of the downloads in [CREDITS.md](CREDITS.md). A `.pack` is gzip of quantised vertices, its `.json` says where each model lies.
- Every model comes twice. The one with `~` is for when a tile has fewer than 62 pixels, as with the whole board in view.
- Stones have no model here: `stones.ts` cuts them out of the same planes and follows the light through them in the shader.
- A moving part (leg, wing, wheel) is a number in its vertices, and `kit.ts` turns it in the vertex shader.
- The board is drawn with fewer pixels while frames take longer than 21 ms (`Light.keepUp`).
- `cd web && mise exec -- node play-jeweller.mjs [scenario]` photographs everything the look shows, to `build/shots/jeweller/`.

## Iterating on models

1. Change the script, run `art:build` and `art:sheet`, and look at the PNG: silhouette, hidden parts, contrast.
2. With `mise run dev` running: `mise run web:play gallery` shows every gem, special and creature as the game draws
   them, `mise run web:play moments` the big moments frame by frame. Pictures go to `build/shots/<look>`.
3. `mise run web:play tiers` puts all 48 gems on the board, in colour (`tiers-colour.png`) and as black silhouettes, in
   order, shuffled (answers in `tiers.txt`) and beside the specials. The tier has to be plain from the silhouette alone.
   It also measures how much of the screen each tier covers, and fails if a step is under 25%. Icons keep that order, with
   poor gems drawn larger than life (`LARGER` in `icons.ts`). `mise run web:play drafted` shows new gems in a full maze.
4. Judge quality at the default distance (`late-wave.png`), not only close by.

## Sound conventions

- **Files:** 48 kHz Ogg Vorbis, one file per group: `battle` (one channel, placed left or right by the game),
  `moments` and `music` (stereo, with their room). `clips.json` says where each sound is; the web host types clip
  names from it. All of it is 1.8 MB; the budget is 5 MB.
- **Key:** D minor. Effects stay on D F G A C, which fits every chord of the music, and the music leaves out E. Only
  `leak` and the few-lives strings clash, with A against B flat. Leave out the fifth harmonic of held sounds: it is a
  major third.
- **Level:** every sound is mastered to the same loudness (-20 dB, loudest 100 ms above 200 Hz), so gains in
  `web/src/looks/classic/audio-effects.ts` and `audio-music.ts` compare directly. Peaks stay under -3 dB before encoding and are
  checked at -1 dB after decoding.
- **Critical hits** come in three sizes (`crit-0` to `crit-2`, `CRIT_NOTES`): a crack, a knock with weight, then glass
  that rings on D, A and G. The game plays only the biggest of a frame, and small ones less often the more there are.
  `web:sound` checks that each size is louder than the last and that a hail of them doesn't pile up.
- **The Stone of God** (`divine-chord`, `play.divine`) comes after the gathering of a special: a bell on D, five gems one by one,
  horns. With the gathering it lasts 2.7 s. Its shots are `cast-13`.
- **Loops** use only frequencies that fit 4 s a whole number of times, so they have no seam.
- **Seeds:** a sound's seed is its name. Adding one leaves the others as they are.
- Python and numpy/scipy are pinned in the script header and `synth.py.lock`; after changing them run
  `mise exec -- uv lock --script tools/audio/synth.py`. ffmpeg comes from the system.

In the game (`web/src/looks/classic/audio-*.ts`): `audio-bank` loads the files, `audio-mix` is the desk (buses, ducking, limiter),
`audio-effects` says what each event sounds like, `audio-composer` writes the music from the run's seed,
`audio-music` plays it and fades its layers. In `web/src/`, for all looks, `audio-mood` tells it what the game is like and
`audio-settings` is the volume box. `COMBINE_FLASH` (0.24 s) and `SPECIAL_FLASH` (0.4 s) in `audio-effects.ts` are when the chord comes after the
event; motion should land on them.

How big a critical hit is comes from `forceOf` in `web/src/crits.ts`; number, cut, knock and sound all follow it. Its
digits are drawn into a small picture at the start (`numbers.ts`). `mise run web:play crits` films a small, a middle and a
huge one and one that kills, at 0 to 600 ms (`crit-*.png`); `critcrowd` fills a late maze with Diamonds at 1x and 8x.

To hear changes: `cd web && mise exec -- node sound.mjs --save` leaves WAVs of every music mood and of battles in
`build/audio/look`. Name parts (`first round settings effects music`) to run only those.

## Jeweller's sound and page

- **Sounds** are recordings, not synthesis. `tools/audio/jeweller/sources/` holds the cut originals (CC0, 3.6 MB, in the repository, so a build needs no
  network), `sources.json` where they come from and their measured pitch. `sounds.py` layers, tunes and names them; `mise run audio:jeweller` masters
  them to `build/audio-jeweller` (2.9 MB) with the same levels and checks as above, and checks that loops have no jump and sounds no late start.
  A new recording: add it to `sources.json`, run `mise exec -- uv run --script tools/audio/jeweller/fetch.py`, and list it in [CREDITS.md](CREDITS.md).
- **Key:** D major. Effects stay on D E F# A B; the music leaves out C sharp and keeps G off the accents of its tune. Only `leak` and the glass of the last
  lives use A sharp. The music is a waltz at 88, B minor in a wave.
- **Room:** clips are dry. `audio-mix.ts` adds a small room to the effects, less of it the nearer the camera is, and a larger one to the music.
- `flash` in the look's `framing.ts` and `GATHER`, `SPECIAL_GATHER` in `sounds.py` are the same times: the gathering ends just before them.
- `cd web && LOOK=jeweller mise exec -- node sound.mjs` measures it, as it does the others. `--save` leaves WAVs in `build/audio-jeweller/look`.
- **Fonts** are cut and renamed by `mise exec -- uv run tools/page/jeweller-fonts.py`, which needs the network; the results are in the repository.

## Nexus's picture

`mise run art:nexus` (6 minutes, skipped while `tools/art/nexus/` is unchanged) writes `build/art/nexus/`, 7.4 MB, loaded only with that look.

- `cradles.py`, `creatures.py` and `world.py` describe the models as solids that melt into each other; `kit.py` turns them into a fine mesh, bakes it onto a
  coarse one and gives each vertex its joint; `pack.py` lays out the maps and the slabs of the floor.
- One model only: `mise exec -- blender --background --factory-startup --python tools/art/nexus/build.py -- endless`, then `uv run --locked --script tools/art/nexus/pack.py`.
- A model has to stay inside the box given to `Sculpt`, or it is cut off flat.
- Crystals have no model here: `crystals.ts` grows them, and its shader follows the light through them.
- The simple copies (`~`) are for when a tile has fewer than 58 pixels, as with the whole board in view. From there the wells of light tell the type by their outline.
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
- gltfpack drops node and material names unless given `-kn -km`. We also pass `-noq`: quantising moves
  each mesh to an unnamed child node with its own scale, which breaks instancing by geometry. And `-kv`, or it
  drops texture coordinates that no material uses.
- Never loop over a Python `set` of mesh elements. Its order varies between runs, and so does the GLB.
- glTF turns texture coordinates upside down: v arrives as 1 - v.
- `art:sheet` uses Cycles on the CPU and need no display. Run one at a time.

## Gotchas in three.js 0.188 and TSL

- `InstancedBufferGeometry.instanceCount` starts as infinite. A mesh whose count is never set fails to draw.
- `PCFSoftShadowMap` is gone from the WebGPU renderer; `PCFShadowMap` with `shadow.radius` is soft.
- Both sides of a `select` are worked out, texture reads included. Split the material to save the cost.
- An RGB render target (`UnsignedInt101111Type`) breaks every blended material: the shader output loses its alpha.
- `PassNode` takes its texture type from its options at every setup, so setting it on the texture does nothing.
- `RenderPipeline` draws its scene pass once a frame. To time it several times a frame, call `nodeFrame.update()`.
- A material with its own `vertexNode` gets no fog and casts no shadow of its own; with `positionNode` it does.
- Something lifted above a creature in the world is pushed aside by perspective. Lift it in view space.
- Bright softboxes in the sky texture show as speckles on rough ground. The ground uses a formula for its sheen.
- Between single frames the GPU lowers its clock, so `web:frames` shows more time than a frame needs under load.

## Blender MCP

Not used. Headless scripts are repeatable and reviewable, and need no open Blender window.
