# Gem TD: design

A modern browser remake of the StarCraft II custom map **Gem TD** (*Gem Tower Defense* by Arieswind), itself a
remake of Bryan K's Warcraft III map. Each round you draw five random gems, keep one, and the rest become the
rocks you build a maze from. The right gems combine into special towers.

| We copy | We make ourselves |
|---|---|
| name, gem types, qualities, recipes, chances | code |
| draft, rocks, upgrades, waves, scoring | models, textures, effects |
| the waypoint layout | sounds and music |
| facts and numbers, in our own tables | every written description |

Never ship or copy the map's assets or text, and don't copy guide text. Numbers may be read from a copy of the map
that the user supplies. Being old doesn't put a
custom map in the public domain. Rules and systems are the safe part to copy; original art, audio and text are
not. Have the name checked before any public or commercial release.

The numbers are in [CONTENT.md](CONTENT.md). They and the rules come from the data and script of the SC2 map; what ours does differently is listed
there under "Where ours differs". Below, **SC2** and **WC3** say which version a rule comes from, **ours** that it is our own.

## Round loop

| Step | Rule | Source |
|---|---|---|
| Draw | Place 5 gems one at a time. Each shows its random type and quality when placed, and nothing tells before | SC2 |
| Keep | Keep one of the five. The other four become rocks | SC2 |
| Combine | 2 alike (type and quality) from this draft make one a quality higher, 4 make it two higher. Two Perfect make a Great, four the Stone of God | SC2 |
| One-round special | If this draft holds a whole recipe, take the special as this round's keep | SC2 |
| Special | Gems from any earlier round, with or without one from this draft, make a special. While the five are being placed, only those that already stand can. It stands where the selected gem stood. Five Perfect gems of different types make the Stone of God | SC2; when, and the Stone of God this way, ours |
| Left behind | The other ingredients turn into rocks | SC2 |
| Downgrade | Lower this round's gem one quality; that is the keep | SC2 |
| Rocks | Remove for free. A new gem needs a free spot, so clear the rock first | SC2 |
| Wave | Comes when the draft is settled. There is no draft timer | SC2 |
| Better chances | Bought in the draft they count for the gems still to be placed, which keep their type and can only get better; the page shows nothing of it. Later they count from the next draft on. They are bought by themselves when a wave ends, before the next draw, unless the player switches that off, and while they are, sparks run around the button; its card says how to switch it; the choice also holds for later runs | ours |
| Building in a wave | No drafting and no rocks removed. Specials, upgrades and better chances are allowed | SC2 |
| Blocking | A placement that fully closes a leg is refused | ours |

Gold buys better **chances** (8 levels) and **upgrades** of special gems. Upgraded chances reach 10% Perfect.
The best chances bring **Lucky Chance** (3 levels): before a draft, pay to pick a type, and one of its gems may turn into a Perfect of it.
Towers also gain levels from kills. A special starts with the kills of all its ingredients.

Ours on top: the blocked leg flashes, a new gem can replace a rock directly, and the player starts the wave or
turns on auto-start. Ready recipes are marked on the board, and every gem lists what it can still become. That
answers a common SC2 complaint about hidden recipes.

## Content at a glance

- **8 gems:** Amethyst (air only), Aquamarine (fast), Diamond (ground only, crits), Emerald (poison), Opal (speed
  aura), Ruby (splash), Sapphire (slow), Topaz (all in range).
- **6 qualities:** Chipped, Flawed, Normal, Flawless, Perfect, Great.
- **13 specials** with one or two paid upgrades: Malachite, Silver, Star Ruby, Jade, Red Crystal, Blood Stone,
  Black Opal, Dark Emerald, Gold, Pink Diamond, Uranium, Yellow Sapphire, Paraiba Tourmaline. Above them the **Stone of God**, the strongest gem there is and the one goal of a whole run.
- **Eight damage types:** each wave has the colour of the one that hurts it most, and each type has one that it is poor against. There is no armour.
- **Waves:** 50, a boss after the 30th, and the finale. Every 4th flies. Creatures differ by health, speed and colour. The
  special abilities people remember (evasion, magic immunity, blink) are from the Dota 2 version.
- **Slates:** SC2 left them out and players asked for them often. Ours follow the WC3 version and are an option of a run, off
  unless it is chosen; a run without them is exactly the SC2 game. Best scores are kept apart. See CONTENT.md.

## Map

- 40x32 tiles, no obstacles. The grid is split in 4, so 80x64 cells. A gem or rock covers 2x2 cells (one tile)
  and may sit at half-tile offsets. A T waystone covers 16 cells.
- Seven T waystones, visited in order. The stem points at the next stop. The straight route is 101 tiles, from the
  top left to the bottom right. They lie as in the map; only the last leg is shorter, 6 tiles instead of about 21.
- Creatures fit through a gap of half a tile. The maze in the user's reference picture has corridors that narrow:
  its spiral has no route if they need a whole tile. Gems that touch at a corner close the gap between them.
- Fliers go straight from waystone to waystone in order and ignore the maze (SC2). One tactic is therefore to put
  strong towers where the straight legs cross the maze.
- Nothing can be built on the last leg, from waystone 7's arrow to the end, so it can't be part of the maze.
- The board edge is a wall. SC2's lava borders let creatures walk round the maze, its most common complaint.

## Modes

A mode is data: wave table, modifiers, finale, scoring. Never branch on mode in the simulation.

- **Damage:** 50 waves with a boss after the 30th, then one that can't die and walks the maze once. The score is the damage dealt
  to it.
- **Swarm (later):** squads of five from wave 9 on, captains, and ten huge creatures at the end. The score is the damage to those.
- **Time (later):** the 50 waves alone; the shortest time from the start to the last kill wins, drafts included.

Their exact rules are in CONTENT.md under "Not built yet".

SC2 offers six difficulties for each mode. They change how much damage creatures take, and how many come late.
**Pace:** rules run in SC2's game seconds, 1.4 of them in a real one at 1x, as the map is played. The same seed plus the same command log reproduces a run, which gives
replays, verified scores and tests.

## Targeting

Automatic targeting should do well by itself, and manual control earns more. How a tower picks its target is ours, SC2 takes what is nearest;
how Emerald, Sapphire and Gold spread their effect from there is SC2's.

1. **Default: First, sticky.** Acquire the target in range with the least *path distance left to the end*.
   That one is closest to leaking. Keep it until it dies, leaves range or is doomed (below).
   Sticky avoids flip-flopping. Nearest and furthest from the tower say nothing about danger in a maze that
   doubles back; always chasing lowest health spreads shots and lets tanks through.
2. **Overkill avoidance.** Each creature tracks damage already in flight. If that kills it, it is doomed and
   towers skip it, unless nothing else is in range. Applies to projectiles, not instant hits.
3. **Passing on.** Emerald, Sapphire and Gold (all qualities, both Golds) keep their target like any other tower, but at each attack they look
   around *that target*, as far as their range without the edge, and shoot the nearest creature without their effect, the target itself
   first. That may be out of their own range. If all have it, the target gets it again. Only the exact effect of the tower's own kind counts: a
   stronger one, or that of a Silver, is as good as none. Shots in flight and time left don't matter. Jade, Silver, Yellow Sapphire
   and all others just hit their target. Slates with a lasting effect (Slow, Poison) go for creatures without it within their range.
4. **Per-tower priority:** First, Strongest, Weakest, Nearest, Spread.
5. **Manual focus.** Order selected towers onto a creature. They hold it while in range, then go back to auto.
   It isn't passed on, so it also turns that off, which players of the original missed.
   Towers not in range yet remember the order for as long as the target lives.

Amethyst and Red Crystal only see fliers; Diamond and Pink Diamond only see ground units.

**Controls:** click and drag-box select, double-click for all of a type on screen, Ctrl-click (Cmd on a Mac) for all of it on
the board with their number, Shift with any of them adds, in every phase. Shift+1..9 puts the selection in a control group and makes it if needed, because browsers on Windows keep Ctrl+1..8
for their tabs; Ctrl+1..9 replaces a group where it gets through. 1..9 recalls, double-tap centres the camera. The bar under the
board does the same for mouse and fingers. Rocks can be selected and grouped too, to plan where gems go: Space puts the next gem of
the draft on the next of them, which are numbered, and a filled rock leaves its group. A box takes rocks only if it has no gems. Right-click focuses fire, S clears it.
All hotkeys stay under the left hand (Space for the gold action, Q/W/E/R for the panel's other actions, A auto-start, S forget focus, D remove rocks, C / Shift+C better chances and autocast, V recipes, T route, G maze guide, Z pause, X / Shift+X speed).
Skill comes from focusing what takes more damage at the moment, burst timing on the boss, and holding
slow heavy towers off targets that are already dying.

## Choosing gems

What an action takes is on the board before it is pressed: a gold ring round each gem it uses, arrows to the one that stays, and the
result's name above that one. What only turns to rock has no mark of its own, and no gem ever has two rings. Pointing at another button, card or recipe
shows that one. One selected gem takes what it needs by itself. Several selected gems make only what they make together, of
just those gems, drafted ones and towers alike; the first one selected stays, and a click on another moves that. One press
does it, without asking again. Specials can be made during a wave.

A selected gem shows its real damage and speed, and the buffs that count with the gem each comes from; pointing at one
marks its source on the board with a quiet ring. Hovering an aura gem shows whom it reaches, except while a
multi-gem plan is shown. Speed is told as what it adds to attacks per second, not as wait.

**Placing a gem is the roll.** Until it lands, the page tells only where it would go and what that does to the way: no card, colour,
range or reach. Then its name stands over it for a moment and its card joins the row. Only the dev mode shows all five, while a gem
of its palette is the tool, so that they can be swapped.

## The end of a run

The score comes first, which is the damage to the finale; a lost run has the wave and what got through instead. Then
who did it: every gem and slate by its damage to the finale, or on a switch in the whole run, one row each because a row is one gem
on the board: choosing it goes there. Gems used up count with what they became. Beside it the gold by source and use, and a few records.
The whole numbers shown add up to the whole total. A run opened from a save without its history says from which wave it counts.
Esc or "Look at the board" hides the screen, Space or the big button brings it back.

Finished runs are kept in **History** (the newest 30, with each difficulty's best score never pushed out), opened from the start screen or the results.
Choosing one rebuilds its final board with its results screen on top; gems can be selected, hovered and grouped with their final level, kills and damage,
route and coverage work, and nothing can be changed or touch a run in progress.

## Path display

- A thin line shows the real route, coloured by leg, neutral where legs share the way; T hides it. The maze comes
  first: the squares that gems and rocks block are lit plates with a bright rim. Fliers get their own dashed line.
- Pointing at a waystone shows the leg that leaves it in full with its length, and the rest faint. A click pins it.
- While placing, preview the *new* route and the change in length ("+14") before the click.
- **Coverage view** (hold Alt): tint the route by expected damage per second, so holes are obvious.
- **Maze guide** (G or the header button): on with Spiral from the first visit, and as the player last left it after that; cycles Off, Spiral and Zigzag templates encapsulating waystones 1, 3 and 5 so six of the eight legs walk the maze. Ghost outlines lie on the ground with the next five numbered 1 to 5; done spots clear, blocked or leg-closing spots step back, and clicks within half a tile snap while placing. Hidden during waves and while viewing finished runs from History; remembered in settings and offered on the first run ever.
- **Leak report** after each wave: markers where leaked units took their last damage, plus health remaining.

## Fixing what players complained about in SC2

| Complaint | Our answer |
|---|---|
| Creatures slip round the maze at the border, or cross to another player | solid edge, route always shown |
| Creatures and the final boss get stuck, worst at 2x and 3x speed | fixed tick; speed only runs more ticks |
| Fliers circle a checkpoint for ever | they reach a point by distance travelled, with no turning radius |
| The endless boss sometimes died, and the run lost its score | damage is counted, it has no health to lose |
| No restart without dying, progress lost | restart at any time, runs saved as seed and commands |
| Can't see what a gem can become | recipe view per gem, ready recipes marked |
| Too much luck | the recipe view helps planning ahead; paid rerolls are a decision below |
| Too little gold late | the map's own prices and gold for now; the user judges after playing |

## Feel

Every action answers within one frame with sound *and* motion. Placement: thud, dust, light bloom. Combine: gems
drawn together, brief hush, chord and flash. Pitch rises with quality and with kill streaks. Hit-stop only on big
moments. Screen shake is small and can be turned off. Errors have a soft, distinct sound and a reason.

**Audio:** WebAudio, positional, voices capped and grouped so 100 hits sound like a texture and not noise.
Music in layers driven by wave intensity and lives left. All of it synthesised or recorded by us, or CC0
with the source listed in `docs/CREDITS.md`.

**Look:** polished, realistic gems are the brightest things on a dark board. Colour tells the
type and shape tells the tier, at the usual distance too: a better gem is larger and more dramatic than the one before.
Glow and clarity rise with the tier too. Each special has a silhouette of its own; stars, suns, rings
and gold are theirs alone. Wherever a gem is named, its icon shows its shape. Rocks are dull and quiet. Creatures
are simple, readable shapes that show the colour they are weak to. Physically based gems with real refraction or a
convincing fake, bloom, soft shadows, coloured light spilling from gems onto the ground, colour grading. All
models are ours. Readability beats spectacle: creature silhouettes and the route stay legible with 100 towers
firing.

**Critical hits** are the only hits with a number. A double hit of a small Diamond is a snap; from about five times on it is
an event, with a slanted number with a mark, crossing cuts, shards that fly on where the shot was going and, seldom, a
breath of standstill. A blow that kills gets more of everything. The blow is at the creature; the number stands just above the
gem that dealt it, so that the player sees which gem was worth its place. It never covers that gem, and goes below it where the
header leaves no room. Quick critical hits of one gem, or one on several creatures, add up in one number that jumps again. At most
nine numbers show, two of them huge, and none covers another: next to each other they step aside or up while still over their own
gem, and without room the bigger one wins. The setting "Damage numbers" turns them off.

**New gems:** until one is kept, each has a glowing outline that hugs its silhouette, gem and setting as one shape, in the same warm
light for all types. It comes up as the gem lands and then stands still; a gem that stands before it hides its part of it. It is the only mark that says "of this draft", and nothing that is done to one gem
changes that of another: pointing at one, on the board or by its card, puts brackets round it, and selecting it one ring. One that can become something has
the green arrow over it without the broken ring that older gems have. Older gems keep their full light and colour.

**Ranges:** a single circle has a clear edge and a faint, even tint inside, without a pattern.

## Architecture

- **`sim/` (Blood -> wasm):** every rule. Fixed 30 Hz tick, seeded RNG, no clock or IO, struct-of-arrays, no
  allocation inside a tick. Input is commands. Output is render buffers plus an event list (hit, death, combine).
- **`web/` (thin TypeScript):** input, renderer, audio, UI. Reads the sim's buffers directly out of wasm memory
  and interpolates between ticks. It holds no game rules.
- **Renderer:** three.js on WebGL2, everything instanced. The Blood sim is the
  experiment; hand-writing a renderer too would spend the budget on plumbing. Revisit only if profiling says so.
- **`tools/art/`:** Blender run headless by Python scripts. The scripts are the source, so any
  model can be regenerated and tweaked by an agent. **`tools/audio/`** works the same way.

**Budgets (this laptop, Intel Arc integrated, 1440p):** 60 fps with 150 towers, 500 creatures and 1000
projectiles. Sim tick under 1 ms. Route recompute under 1 ms. First load under 15 MB.

## Decisions

The user decided the first three and accepted the rest on 2026-12-30.

| Question | Decision |
|---|---|
| Slates | Yes, as a switch on the start screen, off by default |
| Modes | Damage, Swarm and Time, each with SC2's six difficulties |
| Stone of God | In. Four equal Perfect gems of one draft make it, as in SC2, which hardly ever happens. **Five Perfect gems of five different types** make it too: that way is ours, so that a run can work towards it |
| Lives | 15, one per leak, as in SC2 |
| Bosses | As in the map: one after wave 30, no other before the finale |
| Numbers | The map's, untouched. Nothing is tuned until the user has played them |
| Best scores | Start again with these numbers. Those from before stay in the browser's storage, and nothing compares with them |
| Creature abilities from the Dota 2 version | No. Colours and fliers are the SC2 system |
| MVP awards (Dota 2 only) | No bonus damage. Show the best tower per wave and per run as statistics |
| Kills level towers; SC2 players say weak towers steal them | Give each tower credit for its share of the damage |
| "Lucky Chance" | In, as in SC2: it comes with the best chances. The roll is made when a gem is placed, as a surprise. Its rules are in CONTENT.md |
| RMK's extra gems and super towers | Later. Start with the Arieswind 4.6 set |
| Removing rocks during a wave | No |
| Looks (2026-12-31) | Swappable in the settings, with the same rules, saves and scores. First Jeweller (cut stones, brass, ebony), later Nexus (raw crystals, basalt, energy); the first look, Classic, went when both were in and is on the branch `look-classic`. Prototypes are on the branch `look-prototypes` |
| Licence of fonts | OFL is fine too; everything else third-party stays CC0 |

## Sources

The rules and numbers are from the data of the map itself, which the user supplied. The pages below are background, and for slates the source.

- SC2: [arcade page of the original](https://sc2arcade.com/map/1/136921/) (how to play, patch notes, reviews),
  [European copy](https://sc2arcade.com/map/2/95563/) (reviews with strategy),
  [RMK](https://sc2arcade.com/map/1/293032/)
- SC2, read only through search excerpts because the site refuses automated reading:
  [TL.net thread with the 2.x changelog](https://tl.net/forum/sc2-maps/272756-ums-gem-tower-defense),
  [Beating Extreme](https://tl.net/forum/closed-threads/273375-ums-gem-td-beating-extreme)
- WEB: [classic rules](https://www.gemtowerdefense.com/classic-details/),
  [slate rules](https://www.gemtowerdefense.com/season-2-details/),
  [fan wiki](https://gemtowerdefense.fandom.com/wiki/Special_gems)
- WC3: [Gem TD+ changelog](https://github.com/nvs/gem/blob/master/CHANGELOG.md),
  [old tutorial](http://gemtd.blogspot.com/p/tutorial.html), [Gem TD+ helper](https://gemtd.top/)
