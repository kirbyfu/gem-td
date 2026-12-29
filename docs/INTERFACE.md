# Sim and host interface

`sim/exports.blood` is the source; `web/src/sim.ts` is its only caller in the game, `scripts/sim.mjs` in Node.
The host sends commands and ticks, then reads buffers and events. It never works out a rule itself: when it
needs an answer (can this go here, how long would the route be), it asks the sim.

**Tiles and cells.** The board is 40 by 32 tiles, and a gem covers one. Each tile is split into 2 by 2 cells, so
there are 80 by 64: a cell is `y * 80 + x`. A gem or slag covers any 2 by 2 cells and is named by its **anchor**,
the top left one; `cell` in every command is an anchor. It has to fit on open, free cells, or cover exactly one
piece of slag.

Positions and lengths are in tiles. (0, 0) is the middle of the top left tile, so the middle of the gem at an
anchor is (x / 2, y / 2) and the middle of a cell a quarter less each way. "Tenths" are tenths of a tile.

**The route.** A creature needs one free cell, so it fits through a gap of half a tile. It walks from the middle
of one cell to the next in eight directions, diagonally only when both cells beside the step are free: gems that
touch at a corner seal. It passes through the middle of every stop, which is a corner between four cells. In the
route, points below 5120 are cells and 5120 + n is the middle of stop n. A straight step counts 5 tenths, a
diagonal 7, and getting from the middle of a stop to a cell or back 2.5, so that a straight leg is as long as its
stops are apart.

A gem packs as `family | cut << 8`. All buffers are the host's (docs/BLOOD-NOTES.md).

| Export | Answers |
|---|---|
| `sim_new(seed)` / `sim_free(handle)` | a run's handle (`BigInt`) |
| `sim_command(handle, command, cell)` | answer code, below |
| `sim_tick(handle, count)` | runs `count` ticks of 1/30 s; outside a wave they only count |
| `sim_state(handle, u32[18])` | phase, wave, waves, lives, full lives, gold, draft level, next level's cost, kills, alive, route tenths, tick, gems placed, hand x5 |
| `sim_terrain(handle, u8[5120])` | 0 open, 1 clear ground round the breach and lantern, 2 waystone; 1 and 2 are walkable but not buildable |
| `sim_stops(u32[9])` | anchors of the breach, 7 waystones and lantern, each a tile. A waystone is a T of 4 tiles and points at the next stop, always in its row or column |
| `sim_cells(handle, u32[5120])` | `what \| part << 4 \| family << 8 \| cut << 16 \| merge gain << 24`; what: 0 empty, 1 slag, 2 drafted, 3 tower. All four cells of a gem or slag report it; part 0 to 3 is top left (the anchor), top right, bottom left, bottom right |
| `sim_towers(handle, f32[n * 8])` | anchor, family, cut, cooldown 0..1, target x, y (-1 for none), damage, kills |
| `sim_creatures(handle, f32[n * 10])` | id, kind, last x, y, x, y, health 0..1, chilled, venom, path left |
| `sim_shots(handle, f32[n * 6])` | family, cut, last x, y, x, y |
| `sim_events(handle, f32[n * 8])` | events since the last call: kind, a, x, y, x2, y2, value, b |
| `sim_route(handle, command, cell, u32[40985])` | answer code; writes length in tenths, points per leg x8, then the points. Each leg starts and ends with its stops. Command 0 is the route now; place or clear previews it |
| `sim_gem_stats(family, cut, f32[8])` | damage, range, attacks/s, splash, chill, venom/s, arcs, flier damage |
| `sim_wave(wave, f32[n * 4])` | kind, count, health, flies, per group |

Buffers sized for the most the sim holds: 1024 creatures, 2048 shots, 4096 events, 1280 towers.
Interpolate between the last and current position with the time since the tick.

**Phases:** 0 draft, 1 choose, 2 ready, 3 wave, 4 won, 5 lost.

**Commands:** 1 place, 2 keep, 3 merge and keep, 4 clear slag, 5 start wave, 6 raise draft level.

**Answers (low byte):** 0 done, 1 wrong phase, 2 off the board, 3 unbuildable, 4 occupied, even in part, 5 blocks a leg (the
leg is in the next byte), 6 not the anchor of a drafted gem, 7 nothing to merge, 8 not the anchor of slag, 9 too poor, 10 top level, 255 unknown.

**Events:** listed with their fields at the top of `sim/game.blood`.
