# Gem TD: content tables

Source material for `sim/content.blood`. [DESIGN.md](DESIGN.md) has the rules; this file has the numbers and
where each one comes from.

**Source tags**

| Tag | Version | Weight |
|---|---|---|
| SC2 | StarCraft II *Gem Tower Defense* by Arieswind, 2.x to 4.6: arcade page, player reviews, forum changelog | what we copy |
| RMK | StarCraft II *Gem Tower Defense RMK* by Brownin, 2017 on: a later remake with extra content | extras, later |
| WEB | The browser game at gemtowerdefense.com (Flash, now JavaScript) and its fan wiki | fills SC2 gaps |
| WC3 | Warcraft III Gem TD by Bryan K (Bryvx) and Gem TD+ | fills SC2 gaps |
| D2 | The Dota 2 *GemTD* | not used |
| ? | Unknown. A value next to it is our proposal | free to change |

No public SC2 stat sheet was found. **Assume every stat below is WEB unless it is tagged SC2**, and check it
against the SC2 map in play before calling it a faithful copy.

**Units.** WEB ranges are about a seventh of the WC3 ones (chipped diamond 72 and 500, silver splash 36 and
250). If a WC3 gem is 128 wide, which is our assumption, a tile is about 18.3 WEB units. The range and splash
columns here are already in tiles on that basis. Cooldowns are in seconds.

## Qualities

Chipped, Flawed, Normal, Flawless, Perfect can be drawn. **Great** only comes from combining. (SC2)

### Chances and price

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

WEB, and SC2 agrees where players mention it: a level 8, a last step of 230, 10% perfect at the top, no chipped
left. All eight types are equally likely (WEB implies it, no source gives odds).

## The eight gems

Damage, range and cooldown per quality, Chipped to Great.

| Gem | Targets | Damage type | Effect |
|---|---|---|---|
| Amethyst | air only | violet | long range, hard single hits |
| Aquamarine | both | water | very fast, short range |
| Diamond | ground only | white | 25% chance of double damage; Great x5 |
| Emerald | both | green | poison that also slows |
| Opal | both | water | aura: nearby gems attack faster. The strongest one counts |
| Ruby | both | red | splash; Great hits 3 targets instead, every 0.5 s |
| Sapphire | both | blue | hit slows by 20% |
| Topaz | both | yellow | several targets at once |

| Gem | Chipped | Flawed | Normal | Flawless | Perfect | Great |
|---|---|---|---|---|---|---|
| Amethyst damage | 9-13 | 18-25 | 30-40 | 60-75 | 140-150 | 350-400 |
| range | 7.8 | 8.8 | 9.8 | 10.2 | 11.8 | 12.8 |
| Aquamarine damage | 6-8 | 12-15 | 24-30 | 48-55 | 100-120 | 280 |
| range | 2.7 | 2.8 | 3.0 | 3.1 | 4.3 | 4.6 |
| Diamond damage | 8-12 | 16-18 | 30-37 | 58-65 | 140-150 | 300-350 |
| range | 3.9 | 4.3 | 4.7 | 5.1 | 5.9 | 6.6 |
| Emerald damage | 9-13 | 10-14 | 15-25 | 30-38 | 80-90 | 250 |
| range | 4.3 | 4.3 | 4.7 | 5.5 | 7.0 | 7.0 |
| slow | 15% | 20% | 25% | 30% | 50% | 50% |
| poison per second, seconds | 2, 3 | 3, 4 | 5, 5 | 8, 6 | 16, 8 | 50, 30 |
| Opal damage | 4-5 | 10 | 20 | 40 | 85 | 180 |
| range and aura | 4.7 | 5.5 | 6.2 | 7.0 | 7.8 | 11.7 |
| cooldown cut | 10% | 15% | 20% | 25% | 35% | 50% |
| Ruby damage | 8-9 | 13-16 | 20-25 | 38-44 | 80-104 | 140 |
| range | 6.2 | 6.2 | 6.2 | 6.2 | 7.0 | 7.0 |
| splash radius | 1.4 | 1.4 | 1.6 | 1.6 | 1.6 | none |
| Sapphire damage | 5-8 | 10-13 | 16-21 | 30-40 | 60-75 | 200 |
| range | 3.9 | 5.9 | 6.2 | 6.6 | 10.9 | 15.6 |
| Topaz damage | 4 | 8 | 14 | 25 | 75 | 250 |
| range | 3.9 | 3.9 | 3.9 | 3.9 | 4.7 | 5.5 |
| targets | 3 | 3 | 4 | 4 | 5 | 7 |

**Cooldown:** 1.0 s, except aquamarine 0.5 s at every quality, chipped amethyst, sapphire, topaz and opal 0.8 s,
and Great Ruby 0.5 s. Slow duration is unknown (?, 2 s). WEB poison doesn't stack or refresh while it runs. An
SC2 player agrees on Perfect Opal 35% and Great Opal 50%. SC2 2.2 gave Great Topaz and Great Diamond new effects;
which ones is unknown.

## Special gems

### Recipes

| Special | Ingredients | Confirmed |
|---|---|---|
| Malachite | chipped emerald, chipped aquamarine, chipped opal | SC2 |
| Silver | chipped topaz, chipped diamond, chipped sapphire | SC2 |
| Star Ruby | flawed ruby, chipped ruby, chipped amethyst | SC2 |
| Dark Emerald | perfect emerald, flawless sapphire, flawed topaz | SC2 |
| Jade | normal emerald, normal opal, flawed sapphire | WEB, WC3 |
| Red Crystal | flawless emerald, normal ruby, flawed amethyst | WEB, WC3 |
| Blood Stone | perfect ruby, flawless aquamarine, normal amethyst | WEB, WC3 |
| Black Opal | perfect opal, flawless diamond, normal aquamarine | WEB, WC3 |
| Gold | perfect amethyst, flawless amethyst, flawed diamond | WEB, WC3 |
| Pink Diamond | perfect diamond, normal diamond, normal topaz | WEB, WC3 |
| Uranium 238 | perfect topaz, normal sapphire, flawed opal | WEB, WC3 |
| Yellow Sapphire | perfect sapphire, flawless topaz, flawless ruby | WEB, WC3 |
| Paraiba Tourmaline | perfect aquamarine, flawless opal, flawed emerald, flawed aquamarine | WEB, WC3 |

SC2 players name all 13 specials except Tourmaline's lower form, but only the four marked recipes were found
written down for SC2. No secret recipe is documented for SC2, WC3 or WEB; those belong to D2.

### Stats and upgrades

An upgrade costs gold, uses no gems and keeps the tower's kills.

| Tower | Upgrade price | Damage | Cooldown | Range | Effect |
|---|---|---|---|---|---|
| Malachite | start | 6 | 0.5 | 5.9 | 3 targets |
| Vivid Malachite | 25 | 11 | 0.5 | 6.2 | 4 targets |
| Mighty Malachite | 280 | 45 | 0.55 | 6.2 | every target in range (SC2 too) |
| Silver | start | 20 (WC3) | ? 1.0 | ? 5.5 | splash 2.0 and slow |
| Sterling Silver | ? 25 | 40 (WC3) | ? 1.0 | ? 6.0 | splash 2.0 and slow |
| Silver Knight | 290 (WC3) | 150 (WC3) | ? 1.0 | ? 6.5 | splash 2.0 and slow |
| Star Ruby | start | 40 per second (WC3) | none | ? 3.0 | burns everything in range |
| Blood Star | ? 25 | 50 per second (WC3) | none | ? 3.3 | the same |
| Fire Star | 290 (WC3) | ? 100 per second | none | ? 3.6 | the same |
| Jade | start | 30-35 | 0.5 | 6.2 | poison 5 per second for 2 s, slow 50% |
| Asian Jade | 45 | 50 | 0.5 | 6.2 | poison 10 for 3 s, slow 50% |
| Lucky Asian Jade | 250 | 55 | 0.35 | 6.6 | poison 10 for 4 s, slow 50%; 1% gold, 1% stun 2 s, 5% x4 damage |
| Red Crystal | start | 50-75 | 0.8 | 10.2 | air only; fliers in range lose 4 armour |
| Red Crystal Facet | ? 100 | 75-100 | 0.8 | 10.9 | 5 armour |
| Rose Quartz Crystal | ? 200 | 100-125 | 0.8 | 11.7 | 6 armour |
| Blood Stone | start | 68 | 0.5 | 5.5 | hits everything near, splash 3.1 |
| Ancient Blood Stone | 250 | 240 (SC2) | 0.8 | 5.5 | 15% x3; 10% a 5 s fire, 2500 damage in all |
| Black Opal | start | 150 (SC2) | 1.0 | 6.2 | ? aura +30% damage |
| Mystic Black Opal | 250 | 250 (SC2) | 1.0 | 7.8 | aura +50% damage (SC2), radius 9.3 |
| Dark Emerald | start | 90-150 | 0.8 | 4.3 | 12.5% stun 1.5 s |
| Enchanted Emerald | 250 | 100-200 | 0.7 | 5.5 | 15% stun 2 s, 15% x4 |
| Gold | start | 160-190 | 1.0 | 6.2 | 25% x2; hit takes 5 armour; hits ground too |
| Egyptian Gold | 210 | 160-200 | 0.75 | 6.2 | 30% x2; hit takes 8 armour |
| Pink Diamond | start | 150-175 | 0.75 | 6.2 | ground only; 10% x5 |
| Great Pink Diamond | 175 | 175-225 | 0.65 | 6.6 | ground only; 10% x8 |
| Uranium 238 | start | 47 | 0.25 | 3.5 | everything in range, which is slowed by 50% |
| Uranium 235 | ? 250 | 64 | 0.25 | 4.6 | the same, smaller slow radius |
| Yellow Sapphire | start | ? 100 | 0.8 | ? 6.0 | splash 3.1 and slow |
| Star Yellow Sapphire | ? 250 | 300 (SC2) | 0.8 | 6.6 | splash 3.1 and slow, damage aura of unknown size |
| Tourmaline | start | 10-400 | 0.75 | 6.6 | 20% storm: 200 per second for 3 s; aura takes 4 armour, radius 4.7 |
| Paraiba Tourmaline | 350 | 30-420 | 0.75 | 6.8 | 20% storm: 250 per second for 3 s; aura takes 6 armour, radius 5.1 |

- SC2 numbers come from its 2.2 and 2.4 changelog; later versions may have changed them. That changelog also says
  Dark Emerald and Jade can stun bosses.
- The first Tourmaline is called Paraiba Tourmaline in the recipe lists, and Tourmaline on the WEB wiki.
- An SC2 player reports different auras: Uranium slows 25%, Paraiba adds 20% damage, Gold 40%. One source, unverified.
- SC2 weakened Jade's gold and stun: a player of 4.6 says the gold pays at most once per wave. Gold per payout is
  half the wave number in the Flash game; the current WEB version adds 5.
- Auras of one kind don't add up; the strongest counts. Whether opal haste and the damage auras count together
  differs between versions. Ours: one haste and one damage aura at a time.

### Tower levels

Towers gain a level by kills (all versions). SC2 goes to about level 12 and the maximum is rare. Numbers are
unknown. ? Proposal: a level every 10 kills, +5% of base damage each, at most 12. Combining keeps the kills of
the gems used up (?).

## Damage type against armour colour

Percent of damage, before the armour value. Colour is the wave's weakness.

| Damage type | Yellow | Water | White | Violet | Green | Red | Blue |
|---|---|---|---|---|---|---|---|
| Violet (Amethyst, Gold) | 80 | 80 | 80 | 175 | 80 | 80 | 80 |
| Water (Aquamarine, Opal, Jade, Tourmaline) | 100 | 190 | 80 | 100 | 70 | 100 | 40 |
| White (Diamond, Pink Diamond) | 60 | 100 | 160 | 20 | 100 | 120 | 100 |
| Green (Emerald, Malachite, Dark Emerald) | 70 | 70 | 70 | 150 | 170 | 70 | 70 |
| Red (Ruby, Blood Stone) | 100 | 80 | 100 | 80 | 50 | 180 | 100 |
| Blue (Sapphire, Silver) | 100 | 100 | 100 | 100 | 100 | 100 | 175 |
| Yellow (Topaz, Uranium) | 160 | 100 | 60 | 120 | 70 | 50 | 100 |

WEB (current site; the older wiki table differs slightly for white and yellow). That SC2 has the same idea is
likely: a player notes that ruby does badly against sapphire and the reverse. Poison, burns and storms ignore the
table and armour. Red Crystal, Black Opal, Yellow Sapphire and Star Ruby have no confirmed type.

**Armour value:** damage x 1 / (1 + 0.06 x armour). Negative armour raises damage (WEB, WC3); the
formula breaks down there, so below 0 use 2 - 0.94 ^ (-armour), Warcraft III's rule as we remember it (?).

## Waves

| Fact | Value | Source |
|---|---|---|
| Waves | 50 | SC2 |
| Final test | a damage-test boss as wave 51, Damage mode | SC2 |
| Fliers | every 4th wave | SC2 |
| Creatures per wave | 10, one a second | WEB, WC3; SC2 ? |
| Boss waves | 30 and 50 | SC2 4.6, one player |
| Armour | rises slowly, plus a fixed amount per difficulty | WEB |
| Slow floor | from about wave 17 creatures have a minimum speed, 25% of normal rising past 70% | WEB |
| Creature abilities (magic immune, evasion, blink, disarm, untouchable) | D2 only. No trace in SC2, WC3 or WEB | |
| Regeneration | not found in any version | |
| Health, speed, armour per wave | not published | ? |

### Weakness by wave (WEB)

Every fourth wave flies and is weak to violet.

| Weak to | Waves |
|---|---|
| Violet, ground | 7, 18 |
| Violet, air | 4, 8, 12, 16, 20, 24, 28, 32, 36, 40 |
| Green | 5, 6, 11, 22, 26, 30 |
| White | 3, 9, 21, 29, 39 |
| Yellow | 1, 13, 34, 37 |
| Water | 2, 14, 31 |
| Red | 15, 17, 23, 25, 33, 38 |
| Blue | 10, 19, 27, 35 |

Waves 41 to 50: unknown for a 50-wave game. ? Fliers violet on 44 and 48, ground 41 to 50 in order green, white,
yellow, (air), red, blue, water, (air), white, violet.

### Health, speed and armour

? Ours, tuned with `mise run balance`: health 8 on wave 1, growing 30% a wave to wave 20 and 10% after; fliers 80%
of that; armour a fifth of the wave number, at most 10; speed 2.2 tiles a second rising to 3.3. Runners, heavies and
small ones trade health against speed. The bosses of waves 30 and 50 come alone with ten times the health, pay ten
times the gold and cost 5 lives. Easy has 10% less health.

## Economy and lives

| Item | Value | Source |
|---|---|---|
| Start | 10 gold, 10 lives | WEB; SC2 ? |
| Kill | wave / 4, rounded down, + 1 | WEB |
| Wave cleared | 5 + 2 x the next wave's number | WEB |
| Leak | 1 life each | WEB; SC2 ? |
| Buying lives | 10 + bought squared, at most 50 lives | WEB. An SC2 player says SC2 can't |
| Gold in SC2 | called minerals; each of the 5 draws spends one vespene | SC2 |
| Late income | players of SC2 call it too low to upgrade the final towers | SC2 |

## Difficulties

SC2 has Easy, Normal, Hard, Extreme, Insane and Absurd for every mode. Its numbers are unknown. WEB adds armour:

| Difficulty | Armour | Score multiplier | Source |
|---|---|---|---|
| Easy | -5 | 1 | WEB |
| Normal | 0 | 2 | WEB |
| Hard | +8 | 4 | WEB |
| Extreme | +12 | 8 | WEB |
| Insane | +16 | 16 | ? |
| Absurd | +20 | 32 | ? |

## Slates (WC3, not in SC2)

SC2 left them out on purpose, so they are an option of a run, off unless it is chosen. A slate lies flat, creatures walk
over it, and it doesn't block. Numbers are those of Gem TD+ 1.6.15, read from its public map file and
[source](https://github.com/nvs/gem), with 128 of its units to a tile. Where WEB
([season 2](https://www.gemtowerdefense.com/season-2-details/)) differs, WC3 goes first.

| Slate | Made of a normal | and a flawed | Hits | Damage, every | Range | What else |
|---|---|---|---|---|---|---|
| Hold | topaz | amethyst, sapphire | ground, yellow | 160 + 20 a kill, 3.5 s | melee | stops it for 1.5 s; only takes what isn't stopped; towers within 4.7 turn on it |
| Air | amethyst | emerald, opal, ruby | air, violet | 40, 0.5 s | 6.6 | |
| Opal Vein | opal | ruby, topaz | ground, water | 80, 0.5 s | melee | cooldowns 10% shorter within 5.5 |
| Slow | sapphire | aquamarine, diamond, emerald | ground, white | 100, 0.5 s | melee | 15% slower for good, once, bosses too; other slows count on top |
| Spell | aquamarine | amethyst, diamond | both, water | 30–40, 0.5 s | melee | 25%: a line of 125, 80 to all within 3.9, or 85 to 9 in a fork of 4.7 |
| Poison | emerald | aquamarine, opal, topaz | both, green | 20, 1.25 s | melee | 10 a second and 25% slow for 20.1 s; 10% a level |
| Damage | diamond | opal, sapphire | ground, white | 256 + 10 a kill, 1 s | melee | +10% damage within 1.95 |
| Range | ruby | amethyst, ruby, topaz | both, red | 15, 0.5 s | 4.7 | all in range |

| Combined | From | Hits | Damage, every | Range | What else |
|---|---|---|---|---|---|
| Ancient | Hold + Air | both, white | 640 + 20 a kill, 5 s | melee | stops it for 3 to 7 s and turns towers on it like Hold; armour −6 (fliers −3) meanwhile, −3 (−1) more for each other Ancient |
| Wraith | Opal Vein + Slow | ground, red | 200, 0.3 s | melee | cooldowns 10% shorter within 7.8; what dies within 5 s of a hit blows up: 500 within 1.95, 250 within 5.9 |
| Elder | Spell + Poison | both, blue | 100, 0.33 s | melee | 35%: 150 within 3.9; 150 and half speed for 5 s to ground within 2.7; armour −7 for 25 s; or 200 to 9 in a fork of 4.7. 10% a level |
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
  Range) level like our gems, 5% each 10 kills.
- After a stop a creature can't be stopped again for 2 s, as with our other stuns.
- An explosion only hurts ground creatures.
- A result that would lie too near its family goes to the nearest place that is allowed. In WC3 it lands at random.
- Nothing can be built over a slate, and none goes under a gem or rock. Waystones are fine.

**Balance.** The bot over 300 seeds on Normal finishes 29% of its runs without slates. In runs with them it finishes 18% if
it makes every slate it can, up to two of a kind (8 at the end), and 23% with one of a kind. Each slate costs a keep, and with it gems for specials: 5 or 6 at
the end instead of 9. So slates are no easy way out; whether they pay depends on where they lie. `mise run balance 300 1 slates`.

## RMK extras (later, if at all)

A ninth gem, Morganite; the specials Garnet, Kunzite and White Opal; a second tier of "super" specials made
during a wave; paid rerolls; 100-wave Survival; co-op; an Impossible difficulty. The map claims 115 gems and
combinations. No recipes were found in readable form.

## Simplified for now

Where the simulation does less than the tables above, or fills a gap with a guess worth knowing about:

- **Great Ruby, Great Topaz, Great Diamond** only have the effects listed; SC2's own effects for the last two are
  unknown.
- **Ancient Blood Stone's fire** is a storm like Tourmaline's: it stays on the creature that was hit and burns only
  that one, 500 per second for 5 s.
- **Uranium's slow** comes with its hits, every quarter of a second, rather than from an aura. Uranium 235 only slows
  within 3.5 tiles.
- **Burning towers** (Star Ruby and its upgrades) never attack, so priority and focus do nothing for them.
- **Towers that hit all in range** ignore priority and focus as well.
- **Splash** does 60% around the target, with the same effects as the hit but no critical damage.
- **A stun** is followed by 2 s in which the creature can't be stunned again. Otherwise enough Enchanted Emeralds
  hold the finale for ever.
- **Emerald's and Jade's slow** lasts as long as their poison.
- **Armour removed by a hit** (Gold) stays off for 5 s. It adds to an armour aura; of each sort the strongest counts.
- **Levels and damage auras** also raise poison, burns and storms.
- **Gold found** is 5 plus half the wave number.
- **Kill credit** ignores the finale, and a boss counts as ten kills.
