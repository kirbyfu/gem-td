# Progress

**Milestone 1 is done:** a playable grey-box. `mise run dev`, then http://localhost:5173.

- Rules: drafting, keep, combining 2 or 4 alike, rocks, 8-way routing over eight legs, refused placements, six gem
  types, draft levels for gold, 10 waves, win and lose.
- Map: the StarCraft II waypoint layout, seven T waystones and no obstacles.
- Targeting: least path left, sticky, overkill avoidance, effect awareness.
- Host: route ribbon with preview and length change, blocked leg flash, tower panel, speeds, synthesised sounds.
- Grid: 80x64 cells. A gem covers 2x2 and can sit at half-tile offsets; creatures fit through half-tile gaps.
- `mise run balance`: the bot wins 22 of 30 seeds. Route recompute takes about 0.6 ms in Node.

**Next: milestone 2, the real Gem TD content.** It starts by replacing the invented content. What differs:

| | Build now | [CONTENT.md](CONTENT.md) |
|---|---|---|
| Gems | Garnet, Moonstone, Malachite, Citrine, Obsidian, Fluorite | the 8 Gem TD gems. Malachite becomes a special |
| New behaviour | | air only, ground only, crits, speed aura, multi-target; arcs and armour piercing go |
| Qualities | Rough, Cut, Polished, Brilliant, Radiant, all drawable | Chipped to Perfect drawable, Great by combining only |
| Stats | one multiplier per quality | a table per gem and quality, damage as a range |
| Chances | 6 levels, 860 gold in all | 9 levels, 1000 gold in all |
| Specials | none | 13 recipes with paid upgrades |
| Creatures | Wisp, Dart, Husk, Mote, Drifter, Warden, mixed groups | one kind per wave, 10 creatures, every 4th wave flies |
| Armour | subtracts from each hit | percentage formula, plus colour weaknesses |
| Slow | no floor | minimum speed from wave 17 |
| Gold | start 0, 12 + wave per wave | start 10, 5 + 2 x next wave, kills pay by wave |
| Lives | 20, boss leak costs 10 | 10, one per leak (to be decided) |
| Kills | counted only | level the tower |
| Names in code and UI | slag, breach, lantern, cut, venom, chill | rock, start, end, quality, poison, slow |

Then: downgrade, 50 waves, the final boss and scores, control groups, manual focus, targeting priorities,
coverage view, leak report.

**Open:** the user's decisions at the end of [DESIGN.md](DESIGN.md). The design's budgets are not measured at the
stress load yet (milestone 3). `gem.glb` has not been loaded in three.js.
