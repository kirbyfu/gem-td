# Art and audio assets

Scripts in `tools/` are the source. Everything in `build/` is generated and gitignored.
Tools and tasks are in `.config/mise/conf.d/assets.toml`.

## Commands

```sh
mise trust && mise install          # once: Blender 5.3.1 (1.3 GB), gltfpack, uv
mise run art:gem                    # build/art/gem.glb
mise run art:gem -- --cut 5 --color '#8a5cff' --name gem_test
mise run art:preview                # a PNG beside every GLB in build/art
mise run art:preview build/art/gem.glb
mise run audio:build                # build/audio/*.ogg, fails on clipping or wrong length
```

- `tools/art/common.py`: scene reset, materials, GLB export, preview render.
- `tools/art/gem.py`: the proof model. Copy its shape for new models.
- `tools/audio/synth.py`: one function per sound, listed in `SOUNDS`.

## Model conventions

- **Units:** 1 unit is one grid cell. A tower's socket stays within 0.9 units across.
- **Axes:** build Z up in Blender. The exporter converts to Y up, which three.js expects.
- **Origin:** centre of the base, on the ground, so a model placed at y = 0 stands on the board.
- **Triangles:** budgets are enforced by `export_glb`. Gem 600 (cut 3 is 226, cut 5 is 302). Starting
  points for the rest: named tower 1500, creature 800, boss 5000, map prop 500.
- **Names:** files `snake_case.glb`. Nodes are parts (`socket`, `crystal`, `core`), materials are
  substances (`stone`, `crystal`, `core`). The game finds parts by these names, so renaming breaks it.
- **Shading:** flat facets. `crystal` has a brightness per facet in `COLOR_0`; keep `vertexColors` on
  if you replace its material.
- **Colour:** pass sRGB hex; `hex_rgb` converts it to linear.
- **Randomness:** always a seeded `random.Random`, so a script gives the same model every time.

## Iterating with previews

1. Change the script, run its `art:` task, then `art:preview` (about 17 s per model).
2. Open the PNG and look at it. Check the silhouette, whether parts are hidden, and facet contrast.
3. Render the lowest and highest cut too. A setting that suits cut 3 can blow out at cut 5.
4. Delete test GLBs from `build/art`, or `art:preview` renders them every time.

The preview loads the finished GLB, so it shows what ships. Camera, lights and ground are fixed: change
the model to suit them, not the other way round. It has no bloom, so gems glow less than in the game.

## Sound conventions

48 kHz stereo Ogg Vorbis, peak at -3 dBFS before encoding, checked at -1 dBFS after decoding. Seeded
noise only. Python and numpy/scipy are pinned in the script header and `synth.py.lock`; after changing
them run `mise exec -- uv lock --script tools/audio/synth.py`. ffmpeg comes from the system.

## Gotchas

- Run Blender through mise with `--factory-startup --python-exit-code 1`. Without the second flag a
  Python error still exits 0.
- Blender ignores `PYTHONDONTWRITEBYTECODE`, so scripts set `sys.dont_write_bytecode` themselves.
- gltfpack drops node and material names unless given `-kn -km`. We also pass `-noq`: quantising moves
  each mesh to an unnamed child node with its own scale, which breaks instancing by geometry.
- Never loop over a Python `set` of mesh elements. Its order varies between runs, and so does the GLB.
- Emission on the crystal shell washes out the facets. Put the glow in `core` and keep the shell dark.
- `crystal` uses `KHR_materials_transmission`. In three.js that costs an extra scene pass, so with many
  towers swap in a cheaper material by name. Not measured yet.
- Previews use Cycles on the CPU and need no display. Run one at a time.

## Blender MCP

Not used. Headless scripts are repeatable and reviewable, and need no open Blender window.
