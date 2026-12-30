// Names, colours and words for what the simulation knows by number. No rules here.
import { BASIC, QUALITIES } from './sim'

/** The eight gems, in the order of their kinds. */
export const TYPES = [
  { name: 'Amethyst', color: '#a45cff', about: 'Long range and hard hits, but only against fliers.' },
  { name: 'Aquamarine', color: '#35ddd2', about: 'Attacks very fast. Has to stand close to the route.' },
  { name: 'Diamond', color: '#e8f3ff', about: 'Often hits for double damage. Ground creatures only.' },
  { name: 'Emerald', color: '#2fd56c', about: 'Poisons and slows what it hits.' },
  { name: 'Opal', color: '#ff9fd8', about: 'Makes the gems around it attack faster.' },
  { name: 'Ruby', color: '#ff3a48', about: 'Bursts on impact and hurts everything close by.' },
  { name: 'Sapphire', color: '#4f84ff', about: 'Slows what it hits.' },
  { name: 'Topaz', color: '#ffb81f', about: 'Strikes everything around it at once.' },
] as const

export const QUALITY_NAMES = ['Chipped', 'Flawed', 'Normal', 'Flawless', 'Perfect', 'Great'] as const

/** Where a Great gem does something its lower qualities don't. */
const GREAT: Record<number, string> = {
  0: 'Fliers near it take more damage. It also lifts creatures off the ground, where every gem against fliers can hit them.',
  1: 'Very fast, and makes the gems around it faster.',
  2: 'Its lucky hits do five times the damage, and ground creatures near it take more from everything. Ground creatures only.',
  3: 'Poisons and slows a whole group for a full minute.',
  5: 'Throws fast, bursting shots at three creatures.',
  6: 'Slows a whole group for a full minute.',
  7: 'Strikes everything around it, and from each its lightning leaps on to two more.',
}

/** The specials in the order of their kinds, each with its upgrades. `voice` is the gem it sounds like. The last is the greatest thing there is to make. */
export const SPECIALS = [
  { color: '#1fbf7f', voice: 3, forms: [
    ['Malachite', 'Shoots at everything around it at once.'],
    ['Vivid Malachite', 'Hits three times as hard, and further.'],
    ['Mighty Malachite', 'A heavy shot for everything around it.'],
  ] },
  { color: '#c3d2e6', voice: 6, forms: [
    ['Silver', 'Its hits burst and slow a whole group.'],
    ['Sterling Silver', 'Hits harder and reaches further.'],
    ['Silver Knight', 'Heavy bursts that slow the whole group.'],
  ] },
  { color: '#ff5b36', voice: 5, forms: [
    ['Star Ruby', 'Burns everything near it, all the time.'],
    ['Blood Star', 'Burns hotter and a little further.'],
    ['Fire Star', 'A fierce, wide fire around it.'],
  ] },
  { color: '#6fe08f', voice: 1, forms: [
    ['Jade', 'Slows, and its poison piles up with every hit.'],
    ['Asian Jade', 'Twice the poison, and it also slows what is close to its target.'],
    ['Lucky Asian Jade', 'Adds small chances to stun, hit very hard or find gold.'],
  ] },
  { color: '#ff4f86', voice: 0, forms: [
    ['Red Crystal', 'Fliers only. Every flier near it takes more damage.'],
    ['Red Crystal Facet', 'Reaches further, and fliers near it take even more damage.'],
    ['Rose Quartz Crystal', 'The strongest guard against fliers.'],
  ] },
  { color: '#c3122f', voice: 5, forms: [
    ['Blood Stone', 'Wide bursts, and now and then lightning that leaps through three creatures.'],
    ['Ancient Blood Stone', 'Fast, wide bursts, and heavy lightning through four creatures.'],
  ] },
  { color: '#6a55c8', voice: 4, forms: [
    ['Black Opal', 'Makes the gems around it hit harder.'],
    ['Mystic Black Opal', 'A wide circle in which gems hit much harder.'],
  ] },
  { color: '#0f9a55', voice: 3, forms: [
    ['Dark Emerald', 'Heavy hits that sometimes stun.'],
    ['Enchanted Emerald', 'Stuns more often and can hit very hard.'],
  ] },
  { color: '#ffcf3f', voice: 0, forms: [
    ['Gold', 'What it hits takes more damage from everything for a while. Often hits for double.'],
    ['Egyptian Gold', 'Faster, with lucky hits of four times the damage. What it hits takes even more.'],
  ] },
  { color: '#ff86c4', voice: 2, forms: [
    ['Pink Diamond', 'Ground only. A lucky hit does five times the damage.'],
    ['Great Pink Diamond', 'Ground only. Lucky hits are enormous.'],
  ] },
  { color: '#b7f03a', voice: 7, forms: [
    ['Uranium 238', 'Hurts and slows everything around it without pause.'],
    ['Uranium 235', 'Burns twice as hot and reaches further.'],
  ] },
  { color: '#ffe36b', voice: 6, forms: [
    ['Yellow Sapphire', 'Wide bursts that slow the whole group.'],
    ['Star Yellow Sapphire', 'Bigger, faster bursts that slow more.'],
  ] },
  { color: '#2ee6ff', voice: 1, forms: [
    ['Tourmaline', 'Strikes a second creature with each hit, sometimes with a burst. Ground creatures near it take more damage.'],
    ['Paraiba Tourmaline', 'Stronger bursts, and ground creatures near it take even more damage.'],
  ] },
  { color: '#ffe9b0', voice: 2, forms: [
    ['Stone of God', 'Nothing hits harder, whatever the colour, and it strikes far across the board. The gems around it hit half as hard again.'],
  ] },
] as const

/** The twelve slates in the order of their kinds: three by three two made of gems, and the one combined from them. */
export const SLATES = [
  { name: 'Hold', color: '#ffd24a', voice: 7, about: 'Stops a creature that steps on it, and the towers around it turn on that one.' },
  { name: 'Air', color: '#b983ff', voice: 0, about: 'Shoots at fliers.' },
  { name: 'Ancient', color: '#fff1cf', voice: 2, about: 'Stops what passes for long, also in the air, and makes it take more damage. More of them add to that.' },
  { name: 'Opal Vein', color: '#ff9fe0', voice: 4, about: 'Hits what walks over it, and makes the gems around it attack faster.' },
  { name: 'Slow', color: '#7ab8ff', voice: 6, about: 'Whatever it hits stays slower for good, bosses too.' },
  { name: 'Wraith', color: '#ff5470', voice: 5, about: 'What it hits blows up if it dies soon after. Also makes the gems far around it attack faster.' },
  { name: 'Spell', color: '#45e3e0', voice: 1, about: 'Casts one of three spells now and then.' },
  { name: 'Poison', color: '#5fe36a', voice: 3, about: 'A long poison that slows.' },
  { name: 'Elder', color: '#5a8bff', voice: 2, about: 'Casts one of four strong spells now and then.' },
  { name: 'Damage', color: '#ff9a45', voice: 2, about: 'One heavy hit after another, stronger with each kill. The gems beside it hit harder.' },
  { name: 'Range', color: '#ff6a55', voice: 5, about: 'Hits everything in its range, on the ground and in the air.' },
  { name: 'Viper', color: '#c4f04a', voice: 3, about: 'Hits everything in its range and burns what is near. The gems around it hit harder.' },
] as const

export interface KindLook {
  name: string
  about: string
  color: string
  /** Gem type 0 to 7, 8 to 21 for specials, 22 and up for slates: what it is shaped like. */
  shape: number
  /** Quality of a basic gem, upgrades of a special, 1 for a combined slate. */
  step: number
  special: boolean
  slate: boolean
  /** From 0 to 5: how brightly it shines and how heavily it hits. */
  rank: number
  /** The Stone of God: making it is the moment of a run. */
  grand: boolean
  /** The gem type it sounds like. */
  voice: number
}

/** How each kind looks and what it is called, by its number. */
export const KIND_LOOKS: readonly KindLook[] = [
  ...Array.from({ length: BASIC }, (_, kind) => {
    const shape = Math.floor(kind / QUALITIES)
    const step = kind % QUALITIES
    const { name, color, about } = TYPES[shape]!
    return { name: `${QUALITY_NAMES[step]} ${name}`, about: (step === 5 && GREAT[shape]) || about, color, shape, step, special: false, slate: false, rank: step, grand: false, voice: shape }
  }),
  ...SPECIALS.flatMap(({ color, voice, forms }, i) => forms.map(([name, about], step) => ({ name, about, color, shape: TYPES.length + i, step, special: true, slate: false, rank: forms.length > 1 ? 3 + step : 5, grand: forms.length === 1, voice }))),
  ...SLATES.map(({ name, color, about, voice }, i) => ({ name: `${name} Slate`, about, color, shape: TYPES.length + SPECIALS.length + i, step: Number(i % 3 === 2), special: false, slate: true, rank: Number(i % 3 === 2), grand: false, voice })),
]
/** What it sounds like when it attacks: its shape, or for slates that of a gem. */
export const fireVoice = (kind: number): number => (KIND_LOOKS[kind]!.slate ? KIND_LOOKS[kind]!.voice : KIND_LOOKS[kind]!.shape)
export const kindName = (kind: number): string => KIND_LOOKS[kind]!.name

/** How the hits of each shape look, in the order of `KindLook.shape`. `shot` is a look in effects.ts, `lob` how high it is thrown. */
export interface Attack { shot: number; hit: 'spark' | 'splash' | 'glint' | 'venom' | 'ripple' | 'fire' | 'frost' | 'shock'; size: number; trail: number; lob: number }
const NEEDLE: Attack = { shot: 0, hit: 'spark', size: 0.34, trail: 1.9, lob: 0 }
const DROP: Attack = { shot: 1, hit: 'splash', size: 0.2, trail: 0.6, lob: 0 }
const GLINT: Attack = { shot: 2, hit: 'glint', size: 0.34, trail: 1.2, lob: 0 }
const VENOM: Attack = { shot: 3, hit: 'venom', size: 0.28, trail: 0.7, lob: 0.35 }
const ORB: Attack = { shot: 4, hit: 'ripple', size: 0.34, trail: 0.7, lob: 0 }
const FIRE: Attack = { shot: 5, hit: 'fire', size: 0.36, trail: 1.0, lob: 1 }
const FROST: Attack = { shot: 6, hit: 'frost', size: 0.32, trail: 0.95, lob: 0 }
/** Strikes at once, as lightning. */
const SHOCK: Attack = { shot: 0, hit: 'shock', size: 0.3, trail: 1, lob: 0 }
export const ATTACKS: readonly Attack[] = [
  NEEDLE, DROP, GLINT, VENOM, ORB, FIRE, FROST, SHOCK,
  // Malachite, Silver, Star Ruby, Jade, Red Crystal, Blood Stone, Black Opal, Dark Emerald, Gold, Pink Diamond, Uranium, Yellow Sapphire, Tourmaline, Stone of God
  VENOM, { ...FROST, lob: 0.5 }, FIRE, { ...DROP, hit: 'venom', size: 0.24 }, NEEDLE, FIRE, { ...ORB, size: 0.42 }, { ...VENOM, size: 0.36 },
  { ...NEEDLE, size: 0.42 }, { ...GLINT, size: 0.46 }, SHOCK, { ...ORB, hit: 'frost', size: 0.42, lob: 0.6 }, { ...NEEDLE, hit: 'splash', size: 0.36, trail: 1.2 },
  { ...GLINT, size: 0.5, trail: 2.2 },
  // Hold, Air, Ancient, Opal Vein, Slow, Wraith, Spell, Poison, Elder, Damage, Range, Viper
  GLINT, NEEDLE, GLINT, ORB, FROST, { ...NEEDLE, hit: 'splash' }, DROP, VENOM, ORB, GLINT, { ...NEEDLE, hit: 'splash' }, VENOM,
]

/** Damage types and the colours of creatures share these. The boss and the finale have no colour, which nothing is strong against, and the Stone of God no type. */
export const COLOURS = [
  { name: 'violet', color: '#b06cff' },
  { name: 'water', color: '#3fe0dc' },
  { name: 'white', color: '#f4f7ff' },
  { name: 'green', color: '#43dc74' },
  { name: 'red', color: '#ff5348' },
  { name: 'blue', color: '#4b86ff' },
  { name: 'yellow', color: '#ffcf3a' },
  { name: 'pink', color: '#ff52c5' },
  { name: 'no colour', color: '#d9c7a4' },
  { name: 'no colour', color: '#d9c7a4' },
  { name: 'the same to all', color: '#ffe9b0' },
] as const

/** By damage type the colour that it does less to. */
export const WEAK_AGAINST = [3, 6, 7, 0, 5, 4, 1, 2] as const

/** Creatures, by their look. */
export const CREATURES = [
  { name: 'Walker', plural: 'Walkers', trait: '' },
  { name: 'Runner', plural: 'Runners', trait: '' },
  { name: 'Heavy', plural: 'Heavies', trait: '' },
  { name: 'Mite', plural: 'Mites', trait: '' },
  { name: 'Glider', plural: 'Gliders', trait: '' },
  { name: 'Great glider', plural: 'Great gliders', trait: '' },
  { name: 'Colossus', plural: 'Colossi', trait: '' },
  { name: 'The Endless One', plural: 'The Endless One', trait: "can't die" },
] as const

export const PRIORITIES = [
  ['First', 'The one with the least way left'],
  ['Strongest', 'The one with the most health'],
  ['Weakest', 'The one with the least health'],
  ['Nearest', 'The one closest to the gem'],
  ['Spread', 'The one that the fewest gems attack'],
] as const

export const MODES = [
  { name: 'Damage', about: 'Fifty waves and a boss, then one creature that never dies. The damage you do to it is your score.', ready: true },
  { name: 'Swarm', about: 'Many more creatures. Coming later.', ready: false },
  { name: 'Time', about: 'Beat the clock. Coming later.', ready: false },
] as const

export const DIFFICULTIES = [
  { name: 'Easy', about: 'Every hit does a quarter more damage. Good for learning the recipes.' },
  { name: 'Normal', about: 'The standard game.' },
  { name: 'Hard', about: 'Hits do three quarters of their damage. Slows, poison and specials matter.' },
  { name: 'Extreme', about: 'Hits do half their damage, and late waves are twice as many.' },
  { name: 'Insane', about: 'Hits do a third of their damage, and the last waves are three times as many.' },
  { name: 'Absurd', about: 'Hits do a quarter of their damage. Nobody expects you to finish this.' },
] as const

/** One colour per leg of the route. */
export const LEGS = ['#4f9dff', '#35dccb', '#8fe04a', '#ffe14d', '#ff9a3d', '#ff6470', '#ff86dc', '#b18cff'] as const

export const STOP_NAMES = [
  'the start', 'waystone 1', 'waystone 2', 'waystone 3', 'waystone 4', 'waystone 5', 'waystone 6', 'waystone 7', 'the end',
] as const

/** Why the simulation refused, by answer code. */
export function refusal(code: number): string {
  switch (code & 255) {
    case 1: return "You can't do that right now"
    case 2: return "That's off the board"
    case 3: return 'Nothing can be built there'
    case 4: return "There's no room there"
    case 5: {
      const leg = code >> 8
      return `That would cut off ${STOP_NAMES[leg]} from ${STOP_NAMES[leg + 1]}`
    }
    case 6: return 'Pick one of the gems you just placed'
    case 7: return 'No other gem like it to combine with'
    case 8: return "There's no rock there"
    case 9: return 'Not enough gold'
    case 10: return 'The chances are already at their best'
    case 11: return "There's no gem there"
    case 12: return 'Some of its gems are missing'
    case 13: return "It can't be upgraded further"
    case 14: return 'It is already the lowest quality'
    case 15: return "The selected gems can't hit that"
    case 16: return 'A hand only holds Chipped to Perfect gems'
    case 17: return "Those gems don't make that together"
    case 18: return 'Too near a slate of the same family'
    case 19: return "It can't be moved again"
    case 20: return 'Lucky Chance comes with the best chances'
    case 21: return 'One lucky gem a round'
    case 22: return 'Only before the first gem is placed'
    default: return "That didn't work"
  }
}
