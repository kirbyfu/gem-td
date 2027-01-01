# Sim and host interface

`sim/exports.blood` is the source; `web/src/sim.ts` is its only caller in the game, `scripts/sim.mjs` in Node.
The host sends commands and ticks, then reads buffers and events. It never works out a rule itself: when it
needs an answer (can this go here, how long would the route be), it asks the sim.

**Tiles and cells.** The board is 40 by 32 tiles, and a gem covers one. Each tile is split into 2 by 2 cells, so
there are 80 by 64: a cell is `y * 80 + x`. A gem or rock covers any 2 by 2 cells and is named by its **anchor**,
the top left one; `cell` in every command is an anchor. It has to fit on open, free cells, or cover exactly one
rock.

Positions and lengths are in tiles. (0, 0) is the middle of the top left tile, so the middle of the gem at an
anchor is (x / 2, y / 2) and the middle of a cell a quarter less each way. "Tenths" are tenths of a tile.

**The route.** A creature needs one free cell, so it fits through a gap of half a tile. It walks from the middle
of one cell to the next in eight directions, diagonally only when both cells beside the step are free: gems that
touch at a corner seal. It passes through the middle of every stop, which is a corner between four cells. In the
route, points below 5120 are cells and 5120 + n is the middle of stop n. A straight step counts 5 tenths, a
diagonal 7, and getting from the middle of a stop to a cell or back 2.5, so that a straight leg is as long as its
stops are apart.

**Kinds.** Every tower is a row of one table, `KINDS` in `sim/content.blood`, and `kind` is its row number: first
the basic gems as `type * 6 + quality` (types in CONTENT.md's order, Chipped to Great), then each special followed
by its upgrades. Everything a tower does is in its row's columns, so no rule asks which gem it is. Names, colours
and descriptions belong to the host (`web/src/content.ts`), by the same numbers. Kind 79 is the Stone of God, 80 to 91 are slates.

**Slates** are an option of a run. They are towers in every buffer that lists towers, but take no room: `sim_cells` doesn't
show them and the route goes over them. They are named by an anchor like gems, and nothing else has that anchor.

**Colours.** Damage types and the colours of creatures share numbers: 0 violet, 1 water, 2 white, 3 green, 4 red, 5 blue,
6 yellow, 7 pink. Creatures can also have 8, which every type hurts in full (the boss), and 9, which takes three quarters of all
(the finale).

**Looks.** What to show a creature as: 0 walker, 1 runner, 2 heavy, 3 small, 4 flier, 5 great flier, 6 boss,
7 finale. No rule depends on it.

**Rounds.** A round is a draft and what comes after it: 1 to 30 are the waves, 31 the boss, 32 to 51 waves 31 to 50, 52 the finale,
and phase 4 follows that. Everything named wave here counts rounds; the number for the player is in `sim_wave` and `sim_state`
(the boss has 31 like the wave after it, the finale 51). `roundName` in `web/src/game.ts` and `scripts/sim.mjs` puts it in words.

**Time.** Seconds are game seconds of 30 ticks. The page runs 1.4 of them in a real one at 1x (`PACE` in `web/src/sim.ts`).

All buffers are the host's (docs/BLOOD-NOTES.md). `NONE` is 0xffffffff.

| Export | Answers |
|---|---|
| `sim_new(seed, mode, difficulty, options)` / `sim_free(handle)` | a run's handle (`BigInt`). Mode 0 is Damage; difficulty 0 to 5 is Easy to Absurd; options are bits: 1 slates. Others trap |
| `sim_command(handle, command, cell, arg)` | answer code, below. `arg` is 0 where unused |
| `sim_tick(handle, count)` | runs `count` ticks of 1/30 s; outside a wave they only count |
| `sim_dev(handle, command, cell, arg)` | answer code; the dev mode's commands, below |
| `sim_carry(handle, f64[3 + n * 6])` | how many numbers; what the dev commands can't put back exactly, to keep between waves. Listed in `sim/resume.blood` |
| `sim_resume(handle, f64[n], dev)` | answer code; makes a run that dev commands have built again the one that these numbers are from. Below |
| `sim_state(handle, u32[37])` | phase, wave, waves, lives, full lives, gold, chance level, next level's price (0 at the top), kills, alive, route tenths, tick, gems placed, hand x5 (kinds), mode, difficulty, score, 1 for a dev run, 1 with endless lives, anchors of the hand's gems on the board x5 (`NONE` for the others), options, the number of the wave, the highest number, luck level (0 without Lucky Chance), next level's price (0 at the top), the type wished for in this draft or `NONE`, 1 when a gem has become it, the answer code to a wish now, 1 while better chances are bought by themselves |
| `sim_stats(handle, u32[177])` | what was counted in the run, for its end. Below |
| `sim_score(handle, f64[2])` | the damage to creatures that can't die, and the score, which `sim_state` cuts to a whole number |
| `sim_dealt(handle, f64[n * 5])` | count; for each tower in the order of `sim_towers`: anchor, kind, level, damage in the whole run, damage to creatures that can't die. Those of the last sort add up to that of `sim_score`. Damage by poison, burns, storms, spells and explosions is with the tower that caused it, and that of gems used up with what they became |
| `sim_terrain(handle, u8[5120])` | 0 open, 1 clear ground round the start and end and between the last waystone and the end, 2 waystone; 1 and 2 are walkable but not buildable |
| `sim_stops(u32[9])` | anchors of the start, 7 waystones and end, each a tile. A waystone is a T of 4 tiles and points at the next stop, always in its row or column |
| `sim_cells(handle, u32[5120])` | `what \| part << 4 \| kind << 8 \| ready << 16`; what: 0 empty, 1 rock, 2 drafted, 3 tower. All four cells report it; part 0 to 3 is top left (the anchor), top right, bottom left, bottom right. `ready` is 1 when a combine, special or slate can be made here now: never for a drafted gem while drafting |
| `sim_options(handle, cell, u32[32])` | what can be done with the gem at an anchor: can keep, combine result (kind or `NONE`), downgrade result, upgrade result, upgrade price, count n, then n recipe numbers that can be made here now |
| `sim_make(handle, command, u32[n], arg)` | answer code. Combines (3) or makes special `arg` (8) or slate `arg` (12) out of exactly the gems at these anchors, below |
| `sim_offers(handle, u32[n], u32[m * 14])` | count; what the gems at these anchors can become now, below: command, `arg`, resulting kind, the gems it uses x5, the drafted gems that only turn to rock x5, the anchor where the result will stand. `NONE` pads both lists |
| `sim_fits(handle, u32[n], u32[m * 7])` | count; the recipes that all these gems belong to, in any phase: recipe, a bit for each ingredient that is one of them, then for each ingredient x5 a gem: that one, else one on the board, or `NONE`. While drafting towers come first, but a drafted gem is named if there is no other. In a recipe of types the ingredients are its first places, a type each. Slate n is recipe `sim_recipes` + n, with its normal and its flawed gem or its two slates as ingredients |
| `sim_buffs(handle, cell, f32[24])` | 0 if no gem is there. What it does with its buffs, and where those come from; listed in `sim/exports.blood`. A drafted gem is told as if it were kept |
| `sim_reach(handle, cell, kind, u32[n * 2])` | count; the towers that the auras of a kind reach from `cell`, whether it stands there or not, without itself: anchor, then bits: 1 speed, 2 damage, 4 others already give it as much |
| `sim_recipes(u32[n * 8])` | count; result kind, 5 ingredient kinds (`NONE` pads), then for the one that has none, the Stone of God's: how many gems of different types it takes, and of which quality. Else 0, 0 |
| `sim_slates(u32[n * 7])` | count, in the order of their kinds: result kind, its normal gem, the flawed gems of which it takes one x3, the two slates it is combined from (`NONE` pads) |
| `sim_spell(number, f32[10])` | a spell that slates cast: shape (0 around, 1 line, 2 cone, 3 the target only), damage, reach, width, most targets, 1 if it hits air, slow, its seconds, share added to the damage taken, its seconds |
| `sim_lay(handle, kind, cell, without)` | answer code: whether a slate of that kind may lie at `cell`, with the one at `without` (or `NONE`) gone |
| `sim_recipe_state(handle, u32[n])` | count; per recipe, a bit for each ingredient on the board (drafted or tower), and bit 7 when it can be made now. So all ingredients without bit 7 means, in a draft, that it has to wait until all gems are placed; after the run bit 7 is never set. A recipe of types sets as many of the first bits as there are types, at most those it takes, and from bit 8 on one for each type that is there |
| `sim_towers(handle, f32[n * 12])` | anchor, kind, cooldown 0..1, target x, y (-1 for none), damage, kills (its shares of kills added up, rounded down), level, priority, focused creature's id (0 for none), moves left (slates), 1 if this slate can be combined now |
| `sim_creatures(handle, f32[n * 10])` | id, look, last x, y, x, y, health 0..1, effects (bits: 1 slow, 2 poison, 4 burn, 8 stun, 16 takes more damage, 32 will explode, 64 lifted into the air), colour, path left |
| `sim_shots(handle, f32[n * 5])` | kind, last x, y, x, y |
| `sim_events(handle, f32[n * 8])` | events since the last call: event, a, x, y, x2, y2, value, b |
| `sim_route(handle, command, cell, u32[40985])` | answer code; writes length in tenths, points per leg x8, then the points. Each leg starts and ends with its stops. Command 0 is the route now; place, clear, dev put or dev erase previews it. Not for slates, which change nothing |
| `sim_coverage(handle, f32[n])` | for each point of the route now, the expected damage per second that ground creatures take there, before colours, difficulty and splash; answers the number of points |
| `sim_kind(kind, f32[75])` | the row of a kind; the columns are listed in `sim/exports.blood` |
| `sim_chances(level, u32[6])` | the number of chance levels; writes the chances in a hundred, Chipped to Perfect, and the price of the next level |
| `sim_luck(level, u32[5])` | the number of luck levels, with 0 for not having it; writes how many rolls of how many succeed, the price of the next level, the price of a wish and the quality it brings |
| `sim_wave(handle, round, f32[11])` | look, count, health, speed in tiles/s, number, colour, flies, 1 for the boss and the finale, seconds between two, lives taken at each waystone, what the difficulty multiplies damage to it by. Rounds 1 to 52; health 0 means it can't die |
| `sim_stress(handle, towers, creatures, shots)` | only for `mise run bench`: fills the board up to these numbers |

Buffers sized for the most the sim holds: 1024 creatures, 2048 shots, 4096 events, 2560 towers (gems and slates).
Interpolate between the last and current position with the time since the tick.

**Phases:** 0 draft, 1 choose, 2 ready, 3 wave, 4 over (the finale has been scored), 5 lost.

**Commands**

| Command | When | Does |
|---|---|---|
| 1 place | draft | puts the next gem at `cell` |
| 2 keep | choose | keeps the gem; the other drafted gems become rocks |
| 3 combine | choose | 2 alike in the draft make one a quality higher, 4 two higher; that is the keep |
| 4 clear | before a wave | removes the rock |
| 5 start | ready | starts the wave |
| 6 raise chances | not over | pays for the next chance level. In the draft it counts for the gems not placed yet too, below |
| 7 downgrade | choose | keeps the gem one quality lower |
| 8 special | not over | makes recipe `arg` at `cell`, whose gem must be an ingredient. Other ingredients become rocks. If any ingredient is from this draft, it is the keep. In the draft only towers are ingredients, and hand, placed gems and phase stay as they are |
| 9 upgrade | not over | pays to upgrade the special |
| 10 priority | any time | 0 First, 1 Strongest, 2 Weakest, 3 Nearest, 4 Spread |
| 11 focus | wave | the tower attacks creature id `arg` whenever it can; 0 forgets. Forgotten when the creature is gone |
| 12 slate | choose for gems, not over for slates | only through `sim_make`: slate `arg` (a row of `sim_slates`) out of its two or four drafted gems, which is the keep, or its two slates |
| 13 move | not over | lays the slate at `cell` at the anchor `arg` |
| 14 raise luck | not over, with the best chances | pays for the next level of Lucky Chance |
| 15 wish | draft, before its first gem is placed | pays for a chance that a gem of this draft becomes a Perfect of type `arg` (0 to 7), once a round |
| 16 auto raise | not over | with `arg` 1 the end of each wave buys better chances by itself, with 0 it doesn't any more |

**Specials in the draft.** Until all five are placed (phase 1), a drafted gem is never an ingredient, because it would be the keep and end the draft early.
It is passed over where the sim picks the gems, has no offers and no `ready`, and naming it in 8 or `sim_make` is answered with 1.

**The hand in the draft.** `sim_state` has all five kinds from the start, which saves need. The page shows none before it is placed.

**Better chances in the draft.** The gems still in hand are read again from the same rolls with the new level's table: the type stays and the quality stays or
rises, never falls. Each that rose has an event 36, after 15 and 33, which the page keeps to itself. The rolls come from the seed and the round, so nothing else is kept for it,
no other hand changes, and saving and opening again gives the same. Bought later in the round it counts from the next hand on.

**Buying by itself.** While 16 is on, the end of a wave pays for levels of chances, then of luck, one after the other for as long as the gold lasts: after its
event 12 and before the next hand is dealt, as commands 6 and 14 would, with their events and statistics. Switching it on buys nothing, and neither does the end of the run.

**Lucky Chance.** The first level comes with the last level of the chances (events 15, then 33). A wish is rolled for as each gem is
placed: `hand` holds what was dealt until then, and nothing tells beforehand. A gem that comes true changes in `hand` too, and event 35
follows its Placed. Each place of each hand has one roll, worked out from the seed, the round and the place, so a refused
command uses none up, and hands and fights are the same with a wish or without. The wish ends with the draft.

**Statistics** (`sim/stats.blood`) are only written by the rules, never read. Places of `sim_stats`: 0 the wave that counting began
with, 1 the gold then; gold earned by 2 kills, 3 ends of waves (always 0), 4 gems that find it; gold spent on 5 chances, luck and wishes, 6 upgrades; 7 gems
placed, 8 combines, 9 specials made, 10 slates made, 11 upgrades; 12 ticks of waves; 13 the longest route that a wave began with, in
tenths, 14 its wave; 15 the biggest hit that wasn't critical, 16 its kind, 17 its wave; 18 to 20 the same of critical hits. From 21 on
three for each wave from the first: gold earned, lives lost, creatures that got through. Unless the dev mode changed the gold,
1 + 2 + 3 + 4 - 5 - 6 is what is left. Hits are counted as they are shown, whatever health was left.

**Choosing the gems.** Commands 3 and 8 pick the other gems themselves: from the draft, then the towers with the least kill
credit. `sim_make` takes the player's choice instead. The first anchor becomes the result and no other gem is touched. It
needs the same phases, two or four alike of this draft for 3 (four Perfects make the Stone of God), and for 8 one gem for each ingredient or type, which in the draft have to be towers. `sim_offers` tells
which gems would go before anything happens: for one gem all that commands 2, 3, 7 and 8 would do with it, for several only
what they make among themselves, the earliest of each kind first. The page shows an offer on the board and sends its gems back
as they are, so it never guesses. Another thing to make out of gems is another offer in `sim/choice.blood` and another
command in `run_make`.

**Answers (low byte):** 0 done, 1 wrong phase, 2 off the board, 3 unbuildable, 4 occupied, even in part, 5 blocks
a leg (the leg is in the next byte), 6 no drafted gem there, 7 nothing to combine, 8 no rock there, 9 too poor,
10 top level, 11 no tower there, 12 ingredients missing, 13 no upgrade, 14 lowest quality, 15 no such creature or
none this tower can hit, 16 no hand holds that kind,
17 those gems don't make that together or one is named twice, 18 too near a slate of its family, 19 no moves left, 20 no luck before the best chances, 21 already wished in this draft, 22 a gem of the hand is placed already, 255 unknown command, recipe, priority, kind or number.

**Dev commands** (`sim/dev.blood`, `Dev` in `web/src/save.ts`) change a run directly. Any of them, even a refused one,
marks the run as a dev run for good; the page then keeps no best score. Only `sim_resume` can take the mark away. The board's rules hold, and a run that never uses
them is not affected. "Before a wave" is draft, choose or ready.

| Command | When | Does |
|---|---|---|
| 101 draft | any time | goes to the draft before round `arg`, 1 to 52, with the hand that this seed deals there. The board stays; gems of an unfinished draft go, and so does a wave that is on, unpaid. Without lives there are 15 again |
| 102 gold, 103 lives, 104 chance level | not over | sets it to `arg`, without touching the hand. The last chance level brings luck level 1, a lower one takes luck away. Gold and lives stop at a million, and there is at least one life |
| 105 put | before a wave | puts kind `arg`, or with `NONE` a rock, on the anchor `cell`: where a gem could be placed, or in place of what is anchored there. A drafted gem changes like 107. A slate, in runs with them, goes where `sim_lay` allows |
| 106 erase | before a wave | removes the gem, rock or slate. A drafted one goes back to the hand as the next to place |
| 107 hand | draft, choose | makes gem `cell` of the hand, 0 to 4, kind `arg`, Chipped to Perfect |
| 108 settle | draft, choose | ends the draft without a keep; gems already placed become rocks |
| 109 win | wave | every creature dies and pays, those still to come too. The finale is scored as it stands |
| 110 endless | any time | with `arg` 1 leaks cost no lives, with 0 they do again |
| 111 kills | not over | sets the run's kills to `arg` |
| 112 tower kills, 113 tower damage | not over; any time | gives the tower credit for `arg` kills and the level that goes with it; sets the damage it has dealt |
| 114 moves | not over | gives the slate `arg` moves |
| 115 statistic | any time | sets place `cell` of `sim_stats` to `arg`, at most a billion |
| 116 luck level | not over, with the best chances | sets it to `arg`, 1 to 3 |
| 117 wish | draft, choose, with luck | wishes for type `arg` for nothing, at any time in the draft; `cell` 1 when a gem has become it already. `NONE` takes the wish back |

**Saved states** (`web/src/save.ts`) are JSON: `v` (the format's version), `seed`, `mode`, `difficulty`, `options`, `wave` (the one this
is the draft of), `gold`, `lives`, `chances`, `kills`, `hand` (kinds), `placed` (anchors of its gems on the board), `ready`
(the draft is over), `rocks` (anchors) and `towers`, each `[anchor, kind, kills, damage, priority, moves]` without the zeros at the
end; `moves` is for slates. `stats` are the numbers of `sim_stats` without the zeros at the end;
when they are missing, counting begins with that round and its gold. `luck` is the luck level and `wish` the type wished for and 1 if it came true;
without them, as in older saves, luck is what the chances bring and there is no wish. Version 4 had no Stone of God, so the kinds of its slates
are one lower, and are raised when it is opened. Saves from before version 4 had other gems, waves and prices, and
are refused with a message. A save is opened by sending dev commands to a new run, so the rules check every part of it. If the numbers of kinds or
cells ever change, raise `VERSION` and convert older saves in `parse`. A tower's part of a kill and the wait before its next
attack aren't in it, so a battle can go a little differently than it did. Scripts open one with `restore` in Node, or
`window.gemtd.dev.openText(text)` in the page.

**The run that goes on** (`Kept` and `goOn` in `web/src/save.ts`, `web/src/saved.ts`). The page keeps the run being played in `localStorage` under
`gemtd.run`: `id` of the run, `save` as above, `carry` (the numbers of `sim_carry`), `dev`, `endless`, `autoRaise` (command 16; off when missing), and of the page `groups`, `speed` and `auto`. To go on, it
begins a run of that seed, sends the save as dev commands, and calls `sim_resume` with `carry` and `dev`, then sends command 16 if it was on. That puts back the dice of
combat, the ticks, the next creature's id and each tower's cooldown, credit, spare credit, pulse and damage, by its anchor; towers that are
gone are passed over. With `dev` 0 the run is a real one again, without endless lives. It works once in a run, between waves and before
its first tick (else 1), and refuses numbers that no run has (255); refused, it changes nothing and the run stays a dev run. The sim
takes the host's word for `dev`, so only `goOn` may call it; opening saves, scenarios and texts never does. Such a run goes on exactly like one that
never stopped, which `scripts/continued.mjs` checks in `mise run smoke`. What isn't there again: the gems of a draft that is over
(`sim_state` has 0 placed) and the kinds that rocks were, which no rule reads.

**History of finished runs** (`web/src/history.ts`). When a run ends (won through the finale, or lost; dev runs too, marked as such), the page writes a versioned record to `localStorage` under `gemtd.history`: metadata, final `Save` (captured at the end with `ready: true`, wave clamped to the last round and lives to at least 1 so `restore` rebuilds cleanly), and the per-tower `dealt` breakdown. At most 30 records are kept, and the best real score of each difficulty and slate option is never evicted; older records are dropped first if storage fills, without touching `gemtd.run` or best scores. Unreadable or other-version records remain as summary lines without boards. Viewing a record rebuilds its `Save` with `restore` on a separate simulation handle (`Sim.enterPreview`/`leavePreview`) so any kept or in-progress run stays parked untouched, and reports anything the rules refused.

**Events:** listed with their fields at the top of `sim/game.blood`. A Crit names the gem or slate that dealt it by its middle, (x2, y2):
`anchorAt` in `web/src/sim.ts` turns that into the anchor. A shot outlives changes to its tower: after an upgrade or a move it is
the same tower where it stands now, and after a tower was used up the one that took over its kills. There always is one, because
shots are taken back when a wave ends and nothing removes a tower during one.
