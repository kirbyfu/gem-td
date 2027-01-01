# Gem TD: content tables

What `sim/content.blood` and `sim/kinds.blood` hold, and where it comes from. [DESIGN.md](DESIGN.md) has the rules.

**Source: SC2.** Every number here was read from the data and the script of the StarCraft II *Gem Tower Defense* by Arieswind, in a
copy that the user supplied, and checked against a replay of a whole run on Normal. Where its descriptions and its data differ, the
data counts. Other tags: **WC3** is Gem TD+ (slates only), **?** is ours or unproven. No file, art or text of the map is in this
repository.

**Units**

- One SC2 unit is one of our cells, so distances and speeds are halved into tiles.
- Times are SC2 *game* seconds. The map is played at "Faster", 1.4 of them in a real second (the replay says so), so at 1x the page runs
  42 ticks of 1/30 s a second.
- SC2 measures an attack on one creature from the edge of the tower, whose radius is 1.125 cells. **Ranges below are from the middle of the
  gem**, so they have 0.5625 tiles more than the data. Auras, bursts and attacks on everything are measured from the middle already.

## Qualities

Chipped, Flawed, Normal, Flawless and Perfect can be drawn, Great only comes from combining. All eight types are equally likely,
except that waves 1 and 2 have no Amethyst.

| Level | Chipped | Flawed | Normal | Flawless | Perfect | Price of the next level |
|---|---|---|---|---|---|---|
| 0 | 100 | 0 | 0 | 0 | 0 | 20 |
| 1 | 70 | 30 | 0 | 0 | 0 | 50 |
| 2 | 60 | 30 | 10 | 0 | 0 | 80 |
| 3 | 50 | 30 | 20 | 0 | 0 | 110 |
| 4 | 40 | 30 | 20 | 10 | 0 | 140 |
| 5 | 30 | 30 | 30 | 10 | 0 | 170 |
| 6 | 20 | 30 | 30 | 20 | 0 | 200 |
| 7 | 10 | 30 | 30 | 30 | 0 | 230 |
| 8 | 0 | 30 | 30 | 30 | 10 | top level |

## The eight gems

One attack a second, except: Chipped ones every 0.8 s; Aquamarine every 0.5 s, Chipped 0.4; Great Ruby every 0.5 s.

| Gem | Chipped | Flawed | Normal | Flawless | Perfect | Great |
|---|---|---|---|---|---|---|
| **Amethyst** damage | 10–15 | 19–27 | 30–45 | 60–80 | 140–170 | 350–400 |
| range | 6.063 | 6.563 | 7.063 | 8.063 | 9.063 | 9.563 |
| **Aquamarine** damage | 5–8 | 11–15 | 23–30 | 47–55 | 100–120 | 280 |
| range | 3.563 | 3.813 | 4.063 | 4.313 | 4.563 | 5.563 |
| attack speed, radius | – | – | – | – | – | +15%, 5 |
| **Diamond** damage | 7–12 | 17–24 | 29–37 | 57–65 | 140–150 | 300–350 |
| range | 4.063 | 4.313 | 4.563 | 4.813 | 5.063 | 5.563 |
| **Emerald** damage | 3–7 | 9–13 | 15–25 | 29–37 | 80–95 | 275 |
| range | 5.063 | 5.313 | 5.563 | 5.813 | 6.063 | 6.563 |
| slow, seconds | 10%, 3 | 15%, 4 | 20%, 5 | 25%, 6 | 30%, 8 | 40%, 60 |
| poison a second | 2 | 3 | 5 | 8 | 50 | 50 |
| splash in full, half | – | – | – | – | – | 2 |
| **Opal** damage | 7 | 10 | 20 | 40 | 85 | 180 |
| range | 5.063 | 5.313 | 5.563 | 5.813 | 6.063 | 6.563 |
| attack speed, radius | +10%, 4.5 | +15%, 4.75 | +20%, 5 | +25%, 5.25 | +35%, 5.5 | +50%, 6 |
| **Ruby** damage | 7–9 | 12–16 | 20–25 | 37–45 | 80–100 | 175–200 |
| range | 5.063 | 5.063 | 5.063 | 5.063 | 5.063 | 5 |
| splash in full, half | 0.75, 1.25 | 0.75, 1.25 | 1, 1.5 | 0.75, 1.25 | 0.75, 1.25 | 0.75, 1.25 |
| **Sapphire** damage | 4–8 | 9–14 | 15–22 | 30–40 | 60–80 | 275–325 |
| range | 6.063 | 6.313 | 6.563 | 6.813 | 7.063 | 9.063 |
| slow, seconds | 20%, 4 | 25%, 4 | 30%, 4 | 35%, 4 | 40%, 4 | 50%, 60 |
| splash in full, half | – | – | – | – | – | 2 |
| **Topaz** damage | 5 | 8 | 14 | 25 | 75 | 225 |
| range | 3.5 | 3.5 | 3.5 | 3.5 | 4 | 5 |

- **Amethyst** only hits fliers, **Diamond** only ground creatures. **Topaz** hits everything in range.
- **Diamond:** 25% chance of ×2, Great ×5.
- **Great Amethyst:** fliers within 9 take 15% more damage. Once a second it has a 30% chance to lift one ground creature within 4 into the
  air for 8 s, where only what hits fliers can hurt it, and the creature can be lifted again 12 s after the lift began.
- **Great Diamond:** ground creatures within 5 take 15% more damage.
- **Great Ruby:** three targets, each with the splash. **Great Topaz:** each hit goes on to two more creatures for 150, then 75.
- A slow and the poison with it are one effect: they come and go together.

## Special gems

### Recipes

| Special | Ingredients |
|---|---|
| Malachite | chipped emerald, chipped aquamarine, chipped opal |
| Silver | chipped topaz, chipped diamond, chipped sapphire |
| Star Ruby | flawed ruby, chipped ruby, chipped amethyst |
| Jade | flawless emerald, normal opal, flawed sapphire |
| Red Crystal | normal ruby, normal emerald, flawed amethyst |
| Blood Stone | perfect ruby, flawless aquamarine, normal amethyst |
| Black Opal | perfect opal, flawless diamond, normal aquamarine |
| Dark Emerald | perfect emerald, flawless sapphire, flawed topaz |
| Gold | perfect amethyst, flawless amethyst, flawed diamond |
| Pink Diamond | perfect diamond, normal diamond, normal topaz |
| Uranium 238 | perfect topaz, normal sapphire, flawed opal |
| Yellow Sapphire | perfect sapphire, flawless topaz, flawless ruby |
| Tourmaline | perfect aquamarine, flawless opal, flawed emerald, flawed aquamarine |

**Stone of God**, two ways:

- Four equal Perfect gems of one draft combine into it. Two still make a Great. At the best chances (10% Perfect) that is about one hand in a
  million, so it is a wonder and not a plan.
- Five Perfect gems of five different types, standing or drafted, make it like any special. Without a choice of the player, one of a type of
  which there are several goes first, then the one with the fewest kills. Greats and specials don't count.

It has no upgrade. A bot that doesn't plan for it never made it in 240 runs. One that keeps every new Perfect type and buys all chances made
it in 60 of 60: before wave 31 at the earliest, half of the time by 38. With chances of level 5 at most it never did.

A special starts with the kills of all its ingredients, and so does a combined gem. An upgrade keeps them too.

### Stats and upgrades

| Tower | Price | Damage | Every | Range | Effect |
|---|---|---|---|---|---|
| Malachite | recipe | 12 | 1 | 3.5 | all in range |
| Vivid Malachite | 25 | 36 | 1 | 4.5 | all in range |
| Mighty Malachite | 190 | 150 | 1 | 5.5 | all in range |
| Silver | recipe | 20 | 1 | 4.563 | splash 1.5 in full; slow 30% for 4 s |
| Sterling Silver | 25 | 40 | 1 | 5.063 | splash 1.5 in full; slow 30% for 4 s |
| Silver Knight | 190 | 200 | 1 | 6.063 | splash 1.5 in full; slow 30% for 4 s |
| Star Ruby | recipe | 5 | 0.25 | 3.5 | all in range |
| Blood Star | 25 | 10 | 0.25 | 4.5 | all in range |
| Fire Star | 165 | 38 | 0.25 | 5.5 | all in range |
| Jade | recipe | 35 | 0.75 | 5.063 | slow 20% for 5 s; poison 5 a second for 5 s; stacking poison 10 a second for 6 s, up to 5 |
| Asian Jade | 45 | 50 | 0.75 | 5.063 | slow 20% for 5 s, also within 0.75 of the target; poison 5 a second for 5 s; stacking poison 20 a second for 8 s, up to 5 |
| Lucky Asian Jade | 195 | 100 | 0.5 | 5.563 | slow 25% for 6 s, also within 1.25 of the target; poison 8 a second for 6 s; stacking poison 40 a second for 10 s, up to 5; 5% ×5; 1% stun 2 s; 5% gold |
| Red Crystal | recipe | 100–150 | 0.8 | 8.063 | air only; fliers within 7.5 take +20% |
| Red Crystal Facet | 100 | 200–300 | 0.8 | 8.563 | air only; fliers within 8 take +25% |
| Rose Quartz Crystal | 150 | 300–450 | 0.8 | 9.063 | air only; fliers within 8.5 take +30% |
| Blood Stone | recipe | 115 | 1.5 | 5.063 | splash 2 in full; 25% chain lightning 300, 200, 100 |
| Ancient Blood Stone | 225 | 240 | 0.8 | 5.063 | splash 2 in full; 25% chain lightning 500, 350, 250, 400 (the last hits all within 1) |
| Black Opal | recipe | 150 | 1 | 6.063 | gems within 5.5: +30% damage |
| Mystic Black Opal | 275 | 250 | 1 | 7.563 | gems within 7: +50% damage |
| Dark Emerald | recipe | 90–150 | 0.8 | 4.063 | 6.25% stun 1.5 s |
| Enchanted Emerald | 225 | 150–300 | 0.7 | 5.063 | 20% ×4; 12.5% stun 1.5 s |
| Gold | recipe | 160–190 | 1 | 5.063 | 25% ×2; target takes +25% for 5 s |
| Egyptian Gold | 205 | 200–300 | 0.75 | 5.063 | 33.3% ×4; target takes +40% for 5 s |
| Pink Diamond | recipe | 200–225 | 0.75 | 5.063 | ground only; 25% ×5 |
| Great Pink Diamond | 175 | 275–325 | 0.65 | 5.063 | ground only; 25% ×8 |
| Uranium 238 | recipe | 32 | 0.25 | 3.5 | all in range; slow 25% while in range |
| Uranium 235 | 200 | 58 | 0.25 | 4.5 | all in range; slow 25% while in range |
| Yellow Sapphire | recipe | 150 | 1 | 4.063 | splash 2.5 in full; slow 30% for 4 s |
| Star Yellow Sapphire | 180 | 300 | 0.8 | 5.063 | splash 2.5 in full; slow 40% for 4 s |
| Tourmaline | recipe | 10–400 | 0.75 | 5.063 | each hit leaps to another creature for 10–400; 20% burst 250 within 2; ground creatures within 4.5 take +20% |
| Paraiba Tourmaline | 275 | 160–550 | 0.75 | 5.063 | each hit leaps to another creature for 10–400; 25% burst 400 within 2; ground creatures within 4.5 take +30% |
| Stone of God | recipe | 1000–1500 | 0.5 | 8.063 | gems within 7.5, itself too: +50% damage, on top of a Black Opal's |

- The names of the upgrades are ours where the map's differ (its Tourmaline is the Paraiba Tourmaline, ours is that one's upgrade).
- Jade's gold is half the wave's number, rounded up, and each Jade finds it at most once a wave.
- The Tourmalines strike at once, and their second hit goes to another creature within 4.
- Star Ruby and Uranium burn all in range four times a second.

## How effects add up

| Effect | Rule |
|---|---|
| Levels and damage auras | their shares are added: level 3 beside a Black Opal is +60% |
| Attack speed | the best Opal, then ×1.15 by a Great Aquamarine |
| More damage taken | the difficulty × the best of each: Great Amethyst, Great Diamond, Red Crystal, Tourmaline; × Gold's or Egyptian Gold's hit, of which the greater counts |
| Slows | the strongest of each family, multiplied: Emerald and Jade; Sapphire, Silver and Yellow Sapphire; Uranium |
| Stacking poison of Jade | up to 5 doses on a creature, each of the three Jades counts apart |
| Stun | leaves 1% of the speed |
| Least speed | nothing makes a creature slower than 0.25 tiles a second. That goes for the boss and the finale too, so no pile of stuns holds them |

**Tower levels:** one for each 10 kills, +10% of its damage each, at most 12. When a gem of level 12 earns credit, a random one
within 3 tiles below level 12 gets as much. SC2 gives a kill to whoever struck last; **ours shares it by damage, as the user decided**.

## Damage types

A type does ×1.75 against its own colour and ×0.5 against one other, ×1 against the rest and ×0.75 against the finale. Chipped gems have no
weak side, Flawed ones ×0.75. Poison, burns, bursts and chains follow the same table. A creature has one colour, the type that hurts it most.

| Colour | Dealt by | Weak against |
|---|---|---|
| Violet | Amethyst, Red Crystal, Gold | green |
| Water | Aquamarine, Jade, Tourmaline | yellow |
| White | Diamond, Pink Diamond | pink |
| Green | Emerald, Dark Emerald | violet |
| Pink | Opal, Malachite, Black Opal | white |
| Red | Ruby, Star Ruby, Blood Stone | blue |
| Blue | Sapphire, Silver, Yellow Sapphire | red |
| Yellow | Topaz, Uranium | water |

The Stone of God has no type: ×1 against every colour, ×0.75 against the finale. There is no armour in SC2.

## Waves

Every fourth wave flies (✈) straight from waystone to waystone. Ten creatures come 1.5 s apart, the first 1.5 s after the start. Speed is in
tiles a game second.

| Wave | Health | Speed | Weak to | Wave | Health | Speed | Weak to |
|---|---|---|---|---|---|---|---|
| 1 | 10 | 1.125 | yellow | 26 | 8,775 | 2.125 | green |
| 2 | 30 | 1.125 | pink | 27 | 9,750 | 2.125 | blue |
| 3 | 45 | 1.125 | white | 28 | 4,150 | 1.375 | violet ✈ |
| 4 | 60 | 0.875 | violet ✈ | 29 | 13,150 | 2.125 | white |
| 5 | 80 | 1.125 | water | 30 | 15,935 | 2.125 | water |
| 6 | 105 | 1.125 | green | 31 | 17,825 | 2.625 | pink |
| 7 | 155 | 1.125 | water | 32 | 7,245 | 1.625 | violet ✈ |
| 8 | 200 | 0.875 | violet ✈ | 33 | 21,275 | 2.625 | red |
| 9 | 275 | 1.125 | white | 34 | 22,725 | 2.625 | yellow |
| 10 | 425 | 1.125 | blue | 35 | 29,285 | 2.625 | blue |
| 11 | 560 | 1.625 | green | 36 | 10,940 | 1.625 | violet ✈ |
| 12 | 450 | 1.125 | violet ✈ | 37 | 33,105 | 2.625 | yellow |
| 13 | 745 | 1.625 | yellow | 38 | 38,195 | 2.625 | red |
| 14 | 850 | 1.625 | pink | 39 | 43,290 | 2.625 | white |
| 15 | 1,500 | 1.625 | red | 40 | 13,670 | 1.625 | violet ✈ |
| 16 | 725 | 1.125 | violet ✈ | 41 | 56,750 | 3.125 | green |
| 17 | 2,015 | 1.625 | red | 42 | 66,935 | 3.125 | blue |
| 18 | 2,315 | 1.625 | water | 43 | 75,665 | 3.125 | yellow |
| 19 | 2,910 | 1.625 | blue | 44 | 18,795 | 1.875 | violet ✈ |
| 20 | 1,350 | 1.125 | violet ✈ | 45 | 99,780 | 3.125 | red |
| 21 | 3,925 | 2.125 | white | 46 | 116,410 | 3.125 | pink |
| 22 | 4,315 | 2.125 | pink | 47 | 139,695 | 3.125 | white |
| 23 | 5,310 | 2.125 | red | 48 | 27,010 | 1.875 | violet ✈ |
| 24 | 2,515 | 1.375 | violet ✈ | 49 | 172,955 | 3.125 | water |
| 25 | 7,310 | 2.125 | red | 50 | 247,075 | 3.125 | green |

**Hordes:** from wave 31 on Extreme and above, 20 creatures 0.75 s apart; from wave 41 on Insane and Absurd, 30. Then the wave's number counts
half for gold. Fliers always come in tens.

**The boss** comes after wave 30, with a draft of its own: 75,000 health, speed 2.625, no colour, no gold and no kill credit. It takes a life at
each of the seven waystones and one more at the end. **The finale** follows wave 50: it can't die, moves 3.625 a second and walks
the route once. What is dealt to it is the score, after everything that changes damage.

The simulation counts **rounds**: 1 to 30 are the waves, 31 is the boss, 32 to 51 are waves 31 to 50, and 52 is the finale.

## Economy and lives

| Item | Value |
|---|---|
| Start | 10 gold, 15 lives |
| Kill | wave / 4, rounded down, + 1. In a horde wave / 8, rounded down, + 1 |
| Wave cleared | nothing |
| Leak | 1 life |

## Difficulties

| | Easy | Normal | Hard | Extreme | Insane | Absurd |
|---|---|---|---|---|---|---|
| Damage taken | ×1.25 | ×1 | ×0.75 | ×0.5 | ×0.33 | ×0.25 |

The score isn't multiplied. The boss gets the effect twice, and only that of Easy may stack: ×1.5625 (? whether that is 1.25² or 1.5).

## Slates (WC3, not in SC2)

SC2 left them out on purpose, so they are an option of a run, off unless it is chosen. A slate lies flat, creatures walk
over it, and it doesn't block. Numbers are those of Gem TD+ 1.6.15, read from its public map file and
[source](https://github.com/nvs/gem), with 128 of its units to a tile. Where WEB
([season 2](https://www.gemtowerdefense.com/season-2-details/)) differs, WC3 goes first.

| Slate | Made of a normal | and a flawed | Hits | Damage, every | Range | What else |
|---|---|---|---|---|---|---|
| Hold | topaz | amethyst, sapphire | ground, yellow | 160 + 20 a kill, 3.5 s | melee | stops it for 1.5 s; only takes what isn't stopped; towers within 4.7 turn on it |
| Air | amethyst | emerald, opal, ruby | air, violet | 40, 0.5 s | 6.6 | |
| Opal Vein | opal | ruby, topaz | ground, pink | 80, 0.5 s | melee | +11% attack speed within 5.5 |
| Slow | sapphire | aquamarine, diamond, emerald | ground, white | 100, 0.5 s | melee | 15% slower for good, once, bosses too; other slows count on top |
| Spell | aquamarine | amethyst, diamond | both, water | 30–40, 0.5 s | melee | 25%: a line of 125, 80 to all within 3.9, or 85 to 9 in a fork of 4.7 |
| Poison | emerald | aquamarine, opal, topaz | both, green | 20, 1.25 s | melee | 10 a second and 25% slow for 20.1 s; 10% a level |
| Damage | diamond | opal, sapphire | ground, white | 256 + 10 a kill, 1 s | melee | +10% damage within 1.95 |
| Range | ruby | amethyst, ruby, topaz | both, red | 15, 0.5 s | 4.7 | all in range |

| Combined | From | Hits | Damage, every | Range | What else |
|---|---|---|---|---|---|
| Ancient | Hold + Air | both, white | 640 + 20 a kill, 5 s | melee | stops it for 3 to 7 s and turns towers on it like Hold; takes +30% damage (fliers +15%) meanwhile, +15% (+5%) more for each other Ancient |
| Wraith | Opal Vein + Slow | ground, red | 200, 0.3 s | melee | +11% attack speed within 7.8; what dies within 5 s of a hit blows up: 500 within 1.95, 250 within 5.9 |
| Elder | Spell + Poison | both, blue | 100, 0.33 s | melee | 35%: 150 within 3.9; 150 and half speed for 5 s to ground within 2.7; +35% damage taken for 25 s; or 200 to 9 in a fork of 4.7. 10% a level |
| Viper | Damage + Range | both, red | 30, 0.5 s | 5.9 | all in range; burns 50 a second within 3.1; +10% damage within 3.1, 3% more a level up to 40%. 10% a level |

**Rules**

| Rule | Ours | Source |
|---|---|---|
| Base slate | both gems from the same draft; it is the round's keep, and the other gems become rocks | WC3, WEB |
| Combined slate | two that lie on the board, or its four gems from one draft | WC3, WEB |
| When | combining at any time | WC3; WEB only between waves |
| Place | where the chosen gem or slate was, whose tile opens | WC3 |
| Moving | once each, at any time, free; a combined one can move again (`SLATE_MOVES`) | WC3. WEB: 3 times, between waves, the 2nd and 3rd for gold |
| Same family | not within 1.72 of the same slate or of what it goes into (`SLATE_APART`) | WC3 |
| Different kinds | may overlap (`SLATES_OVERLAP`) | WC3 |
| Auras | slates' speed and damage auras don't add to each other, but do to Opal's and Black Opal's | WC3 |
| How many | no limit | WC3, WEB |

**Ours, for want of a number or because the engines differ (?)**

- Melee is 1.4. The line of the Spell slate is 6.2 long and 1.6 wide; a fork opens 45° to each side.
- Their mana isn't modelled. The waits of Hold and Poison stand in for it.
- What levels add to radius and duration is left out. Slates that don't grow in WC3 (Air, Opal Vein, Slow, Wraith, Spell,
  Range) gain 5% each 10 kills, half of what gems do.
- SC2 has no armour, so what lowers it in WC3 raises the damage taken by 5% for each point, and a cooldown cut by 10% is
  11% more attack speed.
- A stop leaves a crawl of 0.25 tiles a second, like every stun here.
- An explosion only hurts ground creatures.
- A result that would lie too near its family goes to the nearest place that is allowed. In WC3 it lands at random.
- Nothing can be built over a slate, and none goes under a gem or rock. Waystones are fine.

**Balance.** Not measured again since the gems have SC2's numbers: `mise run balance 300 1 slates`.

## Against the replay

One run on Normal by one player, in game seconds. Ours are the medians of 12 finished runs of the bot in the spiral maze, which is another maze
with other gems: early waves, where most creatures walk most of the way, should agree, later ones needn't.

| Wave | 1 | 2 | 3 | 4 ✈ | 5 | 6 | 7 | 8 ✈ | 10 | 20 ✈ | 30 | boss | 40 ✈ | 50 | finale |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Replay | 45 | 48 | 45 | 53 | 46 | 48 | 44 | 57 | 48 | 70 | 105 | 75 | 74 | 72 | 557 |
| Ours | 42 | 46 | 47 | 56 | 50 | 47 | 50 | 55 | 59 | 45 | 69 | 127 | 50 | 194 | 480 |

Creatures 1.50 s apart, ten a wave, and 10 × (wave / 4 + 1) gold a wave with nothing for clearing it: the replay has exactly that.

## Where ours differs

- **Board:** the seven waystones are the map's, but the last leg is 6 tiles instead of about 21.
- **Kill credit** is shared by damage (the user's decision).
- **Making specials** is allowed at any time, also from standing gems before a wave and while the hand is being placed. Gems of the hand only count once
  all five are placed. SC2 only takes gems of the hand before a wave and standing ones during it.
- **Better chances bought in a draft** count for the gems of it that aren't placed yet: the same rolls are read with the new chances, so a gem keeps its type
  and can only get better (the user's decision). They can also be bought by themselves at the end of each wave.
- **Who is attacked first** is our own rule (DESIGN.md). Emerald, Sapphire and Gold pass their attacks on from there as in SC2, except when
  the player ordered the target, and creatures that shots in flight will kill come last.
- **Chains** go to the nearest creature they haven't struck, if there is one.
- **Auras** end where their radius does. In SC2 they linger for a second or so.
- **Shot speeds** are ours (?).
- **Stone of God:** SC2 has only the four equal Perfects of one hand. The way over five types is ours (the user's decision).

## Not built yet

Exact rules from the script, so that they can be built from here. Waves are counted from 1; distances in tiles.

### Swarm

- 75 lives. A tower level takes 25 kills. Waves 1 to 8 are those of Damage.
- From wave 9: ten squads of 5, 2 s apart, each creature with 75% of the wave's health. The first of a squad stands in the middle, the others
  half a tile away on both axes. Fliers come in squads too. Hordes don't exist here. Only the first of a squad pays, as much as an ordinary creature.
- From wave 31 on Extreme and above, squads 1, 5 and 10 of waves on the ground are led by a **captain** in place of the first: twice the wave's full health, takes half
  damage, twice the size, pays wave / 2 rounded down + 1, and costs 10 lives when it gets through.
- No boss after wave 30. After wave 50 the finale: ten creatures of 500,000 health, 1.5 s apart, that cost no lives. The score is the damage
  dealt to them until the last is dead or through.

### Time

- 15 lives, waves as in Damage, no boss and no finale. The run ends with wave 50.
- The time runs from the choice of difficulty, drafts included, in game seconds. The shortest wins.

### Lucky chance

- Free at chance level 8: it comes with its first level. Two more levels cost 100 and 150, as paid in the
  replay.
- Between waves and before the first gem of a hand is placed, 125 gold picks one of the eight types. Each gem placed in this hand is then, with a
  chance of 6, 11 or 16 in 101 by level (meant as 5, 10 and 15%), a Perfect of that type. It happens at most once a round, and what isn't used is lost when the wave starts.
- **Ours:** built. The simulation deals the hand before it is placed, unseen, so the lucky gem replaces a dealt one as it is placed, and the
  roll is one of its own that no other depends on. The wish ends with the draft.

### Player levels and unlocks

- Each cleared wave gives its number as experience, × 0.5, 1, 1.5, 2, 2.5 or 3 from Easy to Absurd. Level n takes n² × 80 in all.
- A difficulty opens in each mode by itself, when the one before it was beaten well enough there. Insane also takes level 15, Absurd level 25. Easy and
  Normal are always open.

| To open | Result on | Damage, score | Time, under | Swarm, score |
|---|---|---|---|---|
| Hard | Normal | 3,000,000 | 1:15:00 | 5,500,000 |
| Extreme | Hard | 2,750,000 | 1:30:00 | 4,500,000 |
| Insane | Extreme | 2,500,000 | 1:45:00 | 3,750,000 |
| Absurd | Insane | 2,000,000 | 2:00:00 | 3,000,000 |

- Looks of the rocks open at levels 5, 10, 15 … 65, then 75, 100, 125 and 150.
- Looks of the builder: in each mode one is free, and ten more open with a result on the difficulty in question:

| Set | Easy | Normal | Hard | Extreme | Insane |
|---|---|---|---|---|---|
| Time 1, under | 30:00 | 40:00 | 45:00 | 55:00 | 1:45:00 |
| Time 2, under | 45:00 | 50:00 | 1:00:00 | 1:15:00 | 2:00:00 |
| Damage 1 | 6,000,000 | 5,000,000 | 4,000,000 | 3,500,000 | 2,500,000 |
| Damage 2 | 10,000,000 | 8,000,000 | 6,500,000 | 5,000,000 | 3,000,000 |
| Swarm 1 | 17,500,000 | 15,000,000 | 11,000,000 | 8,000,000 | 5,000,000 |
| Swarm 2 | 25,000,000 | 20,000,000 | 15,000,000 | 10,000,000 | 6,500,000 |

- Tints of the builder: four for 2,500,000 in Damage on Normal, Hard, Extreme and Insane, five for Time under 35, 45, 60, 75 and 120 minutes on Easy to Insane.

### RMK extras

The later remake by Brownin has a ninth gem (Morganite), three more specials, a second tier made during waves, paid rerolls, 100-wave Survival,
co-op and an Impossible difficulty. No recipes were found in readable form.
