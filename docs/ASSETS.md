# Art and audio assets

Scripts in `tools/` are the source. Everything in `build/` is generated and gitignored.
Tools and tasks are in `.config/mise/conf.d/assets.toml`.

## Commands

```sh
mise trust && mise install          # once: Blender 5.3.1 (1.3 GB), gltfpack, uv
mise run art:build                  # every model: build/art/{gems,specials,creatures,props}.glb (3 s)
mise run art:sheet build/art/gems.glb   # a PNG with all its models beside the GLB; without a name for all four
mise run audio:build                # build/audio/*.ogg, fails on clipping or wrong length
```

`dev`, `web:build` and `web:check` run `art:build` themselves; it is skipped while `tools/art` is unchanged.

- `tools/art/kit.py`: hulls, lathes, hoops, limbs, and `Model`, which paints and bakes shade (AO) into vertices.
- `tools/art/gems.py`, `specials.py`, `creatures.py`, `props.py`: the models, one function or table row for each.
- `tools/art/build.py`: builds all of them in one Blender run and enforces the triangle budgets.
- `tools/art/sheet.py`: the contact sheet. `common.py`: scene reset and GLB export.
- `tools/audio/synth.py`: one function per sound, listed in `SOUNDS`.

## Model conventions

- **One mesh for each model**, so that the game draws all copies with one call. The game finds a model by its node
  name (`web/src/models.ts`), so renaming breaks it.
- **Units:** 1 unit is one tile (two by two cells). A gem with its socket stays within 0.9 units across.
- **Axes:** build Z up in Blender. The exporter converts to Y up. Creatures face -y in Blender, which is +z in the game.
- **Origin:** the centre of the base on the ground. Gems and specials are different: the middle of the stone, since
  they float, turn and lean round it.
- **Triangles:** gem 600, special 1500, creature 800, boss 3000, finale 5000, prop 500 with exceptions in `props.py`.
- **Shading:** flat facets, no textures. Colours come from the game, so one model serves every armour colour.
- **Randomness:** always a seeded `random.Random`, so a script gives the same model every time.

### What the vertices carry

| Attribute | Holds |
| --- | --- |
| `COLOR_0.r` | how much of the copy's own colour (gem, armour, glow) it takes, against stone or flesh |
| `COLOR_0.g` | metal: 0 none, 0.5 silver, 1 gold |
| `COLOR_0.b` | glow |
| `COLOR_0.a` | shade: baked AO times a brightness for each facet |
| `TEXCOORD_0`, gems | clarity (0 milky, 1 clear), iridescence |
| `TEXCOORD_0`, creatures | phase of the stride (0 to 1), swing: above 0 a leg, below 0 a wing, 2 a ring that spins |

`web/src/materials.ts` reads them: one material each for gems, stone and creatures.

## Iterating on models

1. Change the script, run `art:build` and `art:sheet`, and look at the PNG: silhouette, hidden parts, contrast.
2. With `mise run dev` running: `mise run web:play gallery` shows every gem, special and creature as the game draws
   them, `mise run web:play moments` the big moments frame by frame. Pictures go to `build/shots`.
3. Judge quality at the default distance (`late-wave.png`), not only close by.

## Sound conventions

48 kHz stereo Ogg Vorbis, peak at -3 dBFS before encoding, checked at -1 dBFS after decoding. Seeded
noise only. Python and numpy/scipy are pinned in the script header and `synth.py.lock`; after changing
them run `mise exec -- uv lock --script tools/audio/synth.py`. ffmpeg comes from the system.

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
