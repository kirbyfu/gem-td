# Facetfall: design

An original browser tower defense in the gem-maze genre. The player drafts gems, builds a maze out of the
ones they don't keep, and combines the rest into stronger towers.

**Originality rule.** Genre mechanics (mazing, drafting, combining) are fair game. Everything expressive is
ours: name, gem families, tower names, recipes, wave roster, creature designs, numbers, UI, art, music
and sound. Don't look up another game's recipe tables, maps, unit names or assets to copy or lightly alter.
One exception, at the user's request: the waypoint layout follows the genre's familiar StarCraft II layout.

## Theme

A lantern burns in the far corner of a drowned observatory. The **Hollow**, creatures made of missing light,
walk in to put it out. The player grows crystals that bend the lantern's light into weapons. Gems are the
brightest things on screen, the ground is dark and wet, the Hollow are silhouettes with lit seams.
Light always means something: brighter means stronger.

## Round loop

1. **Draft.** Place 5 random gems on the grid, one at a time.
2. **Keep.** Keep one, or merge matching drafted gems into a higher cut. The rest turn to **slag**, which blocks
   movement and does nothing else. Slag can be cleared between waves.
3. **Combine.** Kept gems anywhere on the board that satisfy a recipe can fuse into a named tower.
4. **Wave.** The Hollow spawn and visit every waystone in order, then the lantern. A leak dims it (lives).

Gold from kills raises the draft odds level. Placement that would fully block any leg is refused, with the
blocked leg flashing.

## Content (starting point, tune freely)

- **Cuts:** Rough, Cut, Polished, Brilliant, Radiant.
- **Families:** Garnet (burning splash), Moonstone (chill), Malachite (stacking venom), Citrine (arcs between
  targets), Obsidian (slow, heavy, armour piercing), Sunstone (ramps up on one target), Iolite (aura: attack
  speed), Fluorite (long range, bonus to fliers).
- **Recipes:** 12 original named towers, each with a mechanic rather than only bigger numbers. Data table.
- **Glyphs:** our take on support slates. Flat tiles that do *not* block: the Hollow walk over them. Examples:
  slow field, armour shred, delayed detonation, brief hold with cooldown, range lens for adjacent towers.
  Limited count, relocatable between waves, so where the path crosses itself matters.
- **Map:** 40x32 and open, with no obstacles. Seven waystones, each a flat T whose stem points at the next stop;
  every leg is straight, 101 cells in all. Two legs cross right of the middle, where mazes get built. The breach is
  top left, the lantern off in the bottom right corner.
- **Waves:** ground, fast, armoured, swarm, flier (ignores the maze), regenerating, shielded; a boss every 10.

## Modes

A mode is data: wave table, modifiers, finale, scoring. Never branch on mode in the simulation.

- **Normal:** 50 waves. Finale is **the Eclipse**, a boss with unlimited health that walks the whole maze once.
  Score is damage dealt before it reaches the lantern.
- **Swarm (later):** many more units per wave. The finale is a flood of small units; score is total killed.
- **Speedrun (later):** seeded drafts, waves can be called early and overlap, split timer.

The same seed plus the same command log reproduces a run, which gives replays, verified scores and tests.

## Targeting

Automatic targeting is good enough to win Normal. Manual control earns higher scores.

1. **Default: First, sticky.** Acquire the target in range with the least *path distance left to the lantern*.
   That one is closest to leaking. Keep it until it dies, leaves range or is doomed (below).
   Sticky avoids flip-flopping and lets Sunstone ramp. Nearest and furthest from the tower say nothing about
   danger in a maze that doubles back; always chasing lowest health spreads shots and lets tanks through.
2. **Overkill avoidance.** Each creature tracks damage already in flight. If that kills it, it is doomed and
   towers skip it, unless nothing else is in range. Applies to projectiles, not instant hits.
3. **Effect awareness.** Chill, venom and shred towers prefer targets without their effect, then rule 1.
4. **Per-tower priority:** First, Strongest, Weakest, Nearest, Spread. Fluorite defaults to fliers first.
5. **Manual focus.** Order selected towers onto a creature. They hold it while in range, then go back to auto.
   Towers not in range yet remember the order for as long as the target lives.

**Controls:** click and drag-box select, double-click for all of a type on screen, Ctrl+1..9 sets a control
group, Shift+1..9 adds, 1..9 recalls, double-tap centres the camera, right-click focuses fire, S clears it.
Skill comes from focusing the armoured unit during a shred window, burst timing on the Eclipse, and holding
slow heavy towers off targets that are already dying.

## Path display

- An animated ribbon always shows the real route, coloured by leg and numbered at each waystone. Fliers get
  their own dashed line.
- While placing, preview the *new* route and the change in length ("+14") before the click.
- **Coverage view** (hold Alt): tint the route by expected damage per second, so holes are obvious.
- **Leak report** after each wave: markers where leaked units took their last damage, plus health remaining.

## Feel

Every action answers within one frame with sound *and* motion. Placement: thud, dust, light bloom. Merge: gems
drawn together, brief hush, chord and flash. Pitch rises with cut and with kill streaks. Hit-stop only on big
moments. Screen shake is small and can be turned off. Errors have a soft, distinct sound and a reason.

**Audio:** WebAudio, positional, voices capped and grouped so 100 hits sound like a texture and not noise.
Music in layers driven by wave intensity and lantern health. All of it synthesised or recorded by us, or CC0
with the source listed in `docs/CREDITS.md`.

**Look:** physically based gems with real refraction or a convincing fake, bloom, soft shadows, coloured light
spilling from gems onto wet stone, fog, colour grading. Readability beats spectacle: creature silhouettes and
the route stay legible with 100 towers firing.

## Architecture

- **`sim/` (Blood -> wasm):** every rule. Fixed 30 Hz tick, seeded RNG, no clock or IO, struct-of-arrays, no
  allocation inside a tick. Input is commands. Output is render buffers plus an event list (hit, death, merge).
- **`web/` (thin TypeScript):** input, renderer, audio, UI. Reads the sim's buffers directly out of wasm memory
  and interpolates between ticks. It holds no game rules.
- **Renderer:** three.js with WebGPU and a WebGL2 fallback, everything instanced. The Blood sim is the
  experiment; hand-writing a renderer too would spend the budget on plumbing. Revisit only if profiling says so.
- **`tools/art/`:** Blender run headless by Python scripts that export GLB. The scripts are the source, so any
  model can be regenerated and tweaked by an agent. **`tools/audio/`** works the same way.

**Budgets (this laptop, Intel Arc integrated, 1440p):** 60 fps with 150 towers, 500 creatures and 1000
projectiles. Sim tick under 1 ms. Route recompute under 1 ms. First load under 15 MB.
