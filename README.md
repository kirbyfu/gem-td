# Facetfall

A browser tower defense about growing light-bending crystals into a maze. Simulation in
[Blood](https://github.com/anomalyco/blood), compiled to WebAssembly.

```sh
mise trust && mise install   # once
mise run dev                 # play on http://localhost:5173 (add ?seed=7 for a fixed run)
```

| Task | What it does |
|---|---|
| `mise run sim:test`, `sim:check` | Blood tests, types and lint |
| `mise run smoke` | plays a whole game through the wasm, twice, and compares the runs |
| `mise run balance` | plays a simple bot over many seeds |
| `mise run web:check`, `web:build` | types; production build in `dist/` |
| `mise run web:play 10` | with `dev` running: plays the page in headless Chromium, screenshots in `build/shots` |
| `mise run web:sound` | checks that sound comes out: real input in headless Chromium, measured levels |

Design in [docs/DESIGN.md](docs/DESIGN.md), state of the work in [docs/PROGRESS.md](docs/PROGRESS.md).
