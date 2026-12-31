# Gem TD

A modern browser remake of the StarCraft II custom map Gem TD. Rules in Blood compiled to wasm, thin TypeScript
host. The repository folder is still called `facetfall`.

- `docs/DESIGN.md`: what we're building and why. Read it first, including what we copy and what we
  make ourselves.
- `docs/CONTENT.md`: gems, recipes, chances and waves as tables, with the version each comes from.
- `docs/BLOOD-NOTES.md`: commands, wasm memory, gotchas. Read `.claude/skills/blood/SKILL.md` before writing Blood.
- `docs/INTERFACE.md`: commands, buffers and events between `sim/` and `web/`. Update it with the exports.
- `docs/LOOKS.md`: how the game's look is swapped, and how to write and test one.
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
- Never copy the original map's art, audio or text, and never commit its files. Its rules and numbers are fine,
  including ones read from a copy the user supplies.
- Third-party assets must be CC0 and listed in `docs/CREDITS.md`. Fonts may also be under the OFL, with their licence text shipped beside them.
- Laptop with about 5 GB of free RAM: one heavy job (Blender, release build, browser benchmark) at a time.
- **Coordinator only (main thread):** delegate feature work and bug fixes — including medium fixes — to subagents (Claude Opus for now); only do trivial edits inline. Run at most two subagents at a time, using a separate worktree for the second if files overlap. The main thread writes briefs, reviews, merges and deploys. Subagents should carry out their assigned task directly rather than delegating further.
