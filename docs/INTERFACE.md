# Sim and host interface

`sim/exports.blood` is the source; `web/src/sim.ts` is its only caller in the game, `scripts/sim.mjs` in Node.
The host sends commands and ticks, then reads buffers and events. It never works out a rule itself: when it
needs an answer (can this go here, how long would the route be), it asks the sim.

Positions are cells: a cell is `y * 40 + x`, and (x, y) floats are cell centres. Lengths marked "tenths" are
tenths of a cell. A gem packs as `family | cut << 8`. All buffers are the host's (docs/BLOOD-NOTES.md).

| Export | Answers |
|---|---|
| `sim_new(seed)` / `sim_free(handle)` | a run's handle (`BigInt`) |
| `sim_command(handle, command, cell)` | answer code, below |
| `sim_tick(handle, count)` | runs `count` ticks of 1/30 s; outside a wave they only count |
| `sim_state(handle, u32[18])` | phase, wave, waves, lives, full lives, gold, draft level, next level's cost, kills, alive, route tenths, tick, gems placed, hand x5 |
| `sim_terrain(handle, u8[1280])` | 0 open, 1 clear ground round the breach and lantern, 2 waystone; 1 and 2 are walkable but not buildable |
| `sim_stops(u32[9])` | cells of the breach, 7 waystones, lantern. A waystone points at the next stop, always in its row or column |
| `sim_cells(handle, u32[1280])` | `what \| family << 8 \| cut << 16 \| merge gain << 24`; what: 0 empty, 1 slag, 2 drafted, 3 tower |
| `sim_towers(handle, f32[n * 8])` | cell, family, cut, cooldown 0..1, target x, y (-1 for none), damage, kills |
| `sim_creatures(handle, f32[n * 10])` | id, kind, last x, y, x, y, health 0..1, chilled, venom, path left |
| `sim_shots(handle, f32[n * 6])` | family, cut, last x, y, x, y |
| `sim_events(handle, f32[n * 8])` | events since the last call: kind, a, x, y, x2, y2, value, b |
| `sim_route(handle, command, cell, u32[10249])` | answer code; writes length in tenths, cells per leg x8, then the cells. Command 0 is the route now; place or clear previews it |
| `sim_gem_stats(family, cut, f32[8])` | damage, range, attacks/s, splash, chill, venom/s, arcs, flier damage |
| `sim_wave(wave, f32[n * 4])` | kind, count, health, flies, per group |

Buffers sized for the most the sim holds: 1024 creatures, 2048 shots, 4096 events, 1280 towers.
Interpolate between the last and current position with the time since the tick.

**Phases:** 0 draft, 1 choose, 2 ready, 3 wave, 4 won, 5 lost.

**Commands:** 1 place, 2 keep, 3 merge and keep, 4 clear slag, 5 start wave, 6 raise draft level.

**Answers (low byte):** 0 done, 1 wrong phase, 2 off the board, 3 unbuildable, 4 occupied, 5 blocks a leg (the
leg is in the next byte), 6 not drafted, 7 nothing to merge, 8 not slag, 9 too poor, 10 top level, 255 unknown.

**Events:** listed with their fields at the top of `sim/game.blood`.
