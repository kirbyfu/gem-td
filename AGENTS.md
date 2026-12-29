# Facetfall

An original browser gem-maze tower defense. Rules in Blood compiled to wasm, thin TypeScript host.

- `docs/DESIGN.md`: what we're building and why. Read it first, including the originality rule.
- `docs/BLOOD-NOTES.md`: commands, wasm memory, gotchas. Read `.claude/skills/blood/SKILL.md` before writing Blood.
- `docs/INTERFACE.md`: commands, buffers and events between `sim/` and `web/`. Update it with the exports.
- `docs/ASSETS.md`: headless Blender and audio scripts.
- `docs/PROGRESS.md`: current state and next steps. Keep it short and current.

## Rules

- Everything runs through `mise run <task>`. No global installs; pin tools in mise.
- Game rules live only in `sim/`. It is deterministic: fixed tick, seeded RNG, no clock or IO, commands in,
  buffers and events out. `web/` never decides an outcome.
- Content (gems, recipes, waves, modes) is data tables, not branches.
- A rules change comes with a Blood test. Before each commit: `mise run sim:check`, `sim:test`, `smoke` and
  `web:check`; after a web change also `web:play` with `mise run dev` running, and look at the screenshots.
- Asset scripts are source; generated files in `build/` are not committed.
- Third-party assets must be CC0 and listed in `docs/CREDITS.md`.
- Laptop with about 5 GB of free RAM: one heavy job (Blender, release build, browser benchmark) at a time.
